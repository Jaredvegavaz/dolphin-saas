import { z } from "zod";
import {
  calculateExpectedCash,
  type CashMovementInput,
  type ExpectedCashSummary,
  type PaymentBucket,
  type PaymentCashInput,
} from "@dolphin/domain";
import type { CashMovementType, PaymentMethodBucket } from "@dolphin/db";

export interface MxnDenomination {
  readonly cents: number;
  readonly label: string;
  readonly kind: "bill" | "coin";
}

export const MXN_DENOMINATIONS: readonly MxnDenomination[] = [
  { cents: 100000, label: "$1,000", kind: "bill" },
  { cents: 50000, label: "$500", kind: "bill" },
  { cents: 20000, label: "$200", kind: "bill" },
  { cents: 10000, label: "$100", kind: "bill" },
  { cents: 5000, label: "$50", kind: "bill" },
  { cents: 2000, label: "$20", kind: "bill" },
  { cents: 1000, label: "$10", kind: "coin" },
  { cents: 500, label: "$5", kind: "coin" },
  { cents: 200, label: "$2", kind: "coin" },
  { cents: 100, label: "$1", kind: "coin" },
  { cents: 50, label: "$0.50", kind: "coin" },
] as const;

const VALID_DENOMINATION_CENTS = new Set<number>(
  MXN_DENOMINATIONS.map((d) => d.cents),
);

export const denominationCountsSchema = z
  .record(z.string(), z.number().int().min(0).max(100_000))
  .refine(
    (counts) =>
      Object.keys(counts).every((key) =>
        VALID_DENOMINATION_CENTS.has(Number(key)),
      ),
    "Denominación MXN inválida",
  );

export type DenominationCounts = Record<string, number>;

export function createEmptyDenominationCounts(): DenominationCounts {
  const result: DenominationCounts = {};
  for (const denom of MXN_DENOMINATIONS) {
    result[String(denom.cents)] = 0;
  }
  return result;
}

export function calculateDenominationTotalCents(
  counts: Readonly<Record<string, number>>,
): number {
  let total = 0;
  for (const denom of MXN_DENOMINATIONS) {
    const rawCount = counts[String(denom.cents)] ?? 0;
    const count = Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0;
    total += denom.cents * count;
  }
  return total;
}

export const openCashSessionSchema = z.object({
  terminalConfigId: z.string().trim().min(1, "Selecciona una terminal de caja"),
  openingCashCents: z
    .number()
    .int("El fondo inicial debe expresarse en centavos enteros")
    .min(0, "El fondo inicial no puede ser negativo")
    .max(50_000_000, "El fondo inicial excede el límite permitido"),
  openingNotes: z
    .string()
    .trim()
    .max(500, "Las notas no deben exceder 500 caracteres")
    .optional()
    .or(z.literal("")),
  denominationCounts: denominationCountsSchema.optional(),
  /** Whether somebody knows why the drawer does not have what the last close counted. */
  differenceIsKnown: z.boolean().optional(),
});

export type OpenCashSessionInput = z.infer<typeof openCashSessionSchema>;

export const createCashMovementSchema = z.object({
  sessionId: z.string().trim().min(1, "Turno de caja requerido"),
  type: z.enum(["CASH_IN", "CASH_OUT"], {
    message: "Selecciona entrada o salida de efectivo",
  }),
  amountCents: z
    .number()
    .int("El monto debe expresarse en centavos enteros")
    .positive("El monto debe ser mayor a cero")
    .max(50_000_000, "El monto excede el límite permitido"),
  reason: z
    .string()
    .trim()
    .min(3, "Ingresa un motivo de al menos 3 caracteres")
    .max(240, "El motivo no debe exceder 240 caracteres"),
});

export type CreateCashMovementInput = z.infer<typeof createCashMovementSchema>;

export const closeCashSessionSchema = z.object({
  sessionId: z.string().trim().min(1, "Turno de caja requerido"),
  closingCashCents: z
    .number()
    .int("El efectivo contado debe expresarse en centavos enteros")
    .min(0, "El efectivo contado no puede ser negativo")
    .max(100_000_000, "El monto contado excede el límite permitido"),
  closingNotes: z
    .string()
    .trim()
    .max(500, "Las observaciones no deben exceder 500 caracteres")
    .optional()
    .or(z.literal("")),
  denominationCounts: denominationCountsSchema.optional(),
  /** Total of the card terminal's own report, to compare it with what was charged here. */
  terminalReportCents: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  managerPin: z
    .string()
    .trim()
    .regex(/^\d{4,6}$/, "El PIN de gerente debe tener entre 4 y 6 dígitos")
    .optional()
    .or(z.literal("")),
});

export type CloseCashSessionInput = z.infer<typeof closeCashSessionSchema>;

export const reprintShiftZSchema = z.object({
  sessionId: z.string().trim().min(1, "Turno requerido"),
});

export type ReprintShiftZInput = z.infer<typeof reprintShiftZSchema>;

export interface RawOrderPaymentForShift {
  orderId: string;
  orderSubtotalExclCents: number;
  orderTaxCents: number;
  orderDiscountCents: number;
  orderTipCents: number;
  orderRoundingDiffCents: number;
  orderTotalCents: number;
  bucket: PaymentMethodBucket | PaymentBucket;
  amountCents: number;
  tipCents: number;
  isChange: boolean;
}

/**
 * Converts persisted `OrderPayment` rows into `@dolphin/domain` `PaymentCashInput` items.
 * Handles `isChange` rows and prevents double-counting tips when `OrderPayment.amountCents`
 * already includes `tipCents` (e.g., `order.totalCents === consumption + tipCents`).
 */
export function mapOrderPaymentsToShiftInputs(
  rows: readonly RawOrderPaymentForShift[],
): PaymentCashInput[] {
  const byOrder = new Map<string, RawOrderPaymentForShift[]>();
  for (const row of rows) {
    const existing = byOrder.get(row.orderId);
    if (existing) {
      existing.push(row);
    } else {
      byOrder.set(row.orderId, [row]);
    }
  }

  const mapped: PaymentCashInput[] = [];
  for (const orderRows of byOrder.values()) {
    const sample = orderRows[0];
    if (!sample) continue;

    const nonTipOrderTotal =
      sample.orderSubtotalExclCents +
      sample.orderTaxCents -
      sample.orderDiscountCents +
      sample.orderRoundingDiffCents;

    const netOrderPayments = orderRows.reduce((sum, r) => {
      return sum + (r.isChange ? -Math.abs(r.amountCents) : r.amountCents);
    }, 0);

    const totalTipsOnPayments = orderRows.reduce(
      (sum, r) => sum + (r.isChange ? 0 : Math.max(0, r.tipCents)),
      0,
    );

    const amountIncludesTip =
      totalTipsOnPayments > 0 &&
      (netOrderPayments >= nonTipOrderTotal + totalTipsOnPayments ||
        (sample.orderTipCents > 0 &&
          Math.abs(
            sample.orderTotalCents - (nonTipOrderTotal + sample.orderTipCents),
          ) <= 5));

    for (const row of orderRows) {
      if (row.isChange) {
        mapped.push({
          method: row.bucket,
          amountCents: -Math.abs(row.amountCents),
          tipCents: 0,
        });
        continue;
      }

      const tip = Math.max(0, row.tipCents);
      const principalCents =
        amountIncludesTip && row.amountCents >= tip
          ? row.amountCents - tip
          : row.amountCents;

      mapped.push({
        method: row.bucket,
        amountCents: principalCents,
        tipCents: tip,
      });
    }
  }

  return mapped;
}

export interface RawCashMovementForShift {
  id?: string;
  type: CashMovementType;
  amountCents: number;
  reason: string;
}

/**
 * Normalizes `CashMovement` DB rows for `@dolphin/domain` expected-cash math:
 * filters to `CASH_IN` / `CASH_OUT` and normalizes negative seeded `CASH_OUT` amounts.
 */
export function normalizeMovementsForShift(
  movements: readonly RawCashMovementForShift[],
): CashMovementInput[] {
  const normalized: CashMovementInput[] = [];
  for (const m of movements) {
    if (m.type !== "CASH_IN" && m.type !== "CASH_OUT") {
      continue;
    }
    normalized.push({
      id: m.id,
      type: m.type,
      amountCents: Math.abs(m.amountCents),
      reason: m.reason,
    });
  }
  return normalized;
}

export function computeCashSessionSummary(input: {
  openingCashCents: number;
  payments: readonly RawOrderPaymentForShift[];
  movements: readonly RawCashMovementForShift[];
  includeDeliveryCashInDrawer?: boolean;
}): ExpectedCashSummary {
  return calculateExpectedCash({
    initialCashCents: input.openingCashCents,
    payments: mapOrderPaymentsToShiftInputs(input.payments),
    movements: normalizeMovementsForShift(input.movements),
    includeDeliveryCashInDrawer: input.includeDeliveryCashInDrawer,
  });
}
