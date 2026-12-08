import { z } from "zod";
import {
  Cents,
  assertCents,
  assertNonNegativeCents,
  formatCentsToMxn,
  normalizeZero,
} from "../money/index";

export const ShiftStatusSchema = z.enum(["OPENING_CONTROL", "OPEN", "CLOSING_CONTROL", "CLOSED"]);
export type ShiftStatus = z.infer<typeof ShiftStatusSchema>;

export const CashMovementTypeSchema = z.enum(["INCOME", "EXPENSE", "CASH_IN", "CASH_OUT"]);
export type CashMovementType = z.infer<typeof CashMovementTypeSchema>;

export const PAYMENT_BUCKETS = [
  "CASH",
  "CARD",
  "TRANSFER",
  "WALLET_MP",
  "DELIVERY_PLATFORM_PREPAID",
  "DELIVERY_PLATFORM_CASH",
] as const;

export const PaymentBucketSchema = z.enum(PAYMENT_BUCKETS);
export type PaymentBucket = z.infer<typeof PaymentBucketSchema>;

const PAYMENT_METHOD_TO_BUCKET: Readonly<Record<string, PaymentBucket>> = {
  CASH: "CASH",
  EFECTIVO: "CASH",
  CARD: "CARD",
  CARD_BANK: "CARD",
  TARJETA: "CARD",
  TRANSFER: "TRANSFER",
  TRANSFERENCIA: "TRANSFER",
  WALLET_MP: "WALLET_MP",
  MERCADO_PAGO: "WALLET_MP",
  DELIVERY_PLATFORM_PREPAID: "DELIVERY_PLATFORM_PREPAID",
  DIDI_PAY: "DELIVERY_PLATFORM_PREPAID",
  RAPPI_PAY: "DELIVERY_PLATFORM_PREPAID",
  UBER_PAY: "DELIVERY_PLATFORM_PREPAID",
  DELIVERY_PLATFORM_CASH: "DELIVERY_PLATFORM_CASH",
  DIDI_CASH: "DELIVERY_PLATFORM_CASH",
  RAPPI_CASH: "DELIVERY_PLATFORM_CASH",
  UBER_CASH: "DELIVERY_PLATFORM_CASH",
};

/**
 * Resolves any canonical or legacy payment method code to its exact `PaymentBucket`.
 * Throws on unknown methods instead of silently collapsing them into `TRANSFER`.
 */
export function resolvePaymentBucket(method: string): PaymentBucket {
  const normalized = method.trim().toUpperCase();
  const bucket = PAYMENT_METHOD_TO_BUCKET[normalized];
  if (!bucket) {
    throw new Error(`Método de pago no reconocido: "${method}"`);
  }
  return bucket;
}

export interface CashMovementInput {
  id?: string;
  type: CashMovementType;
  amountCents: Cents;
  reason: string;
}

export interface OrderCashInput {
  id?: string;
  totalCents: Cents;
  paymentMethod: string;
  status?: string;
}

export interface PaymentCashInput {
  id?: string;
  amountCents: Cents;
  method: string;
  tipCents?: Cents;
}

export interface BucketTotals {
  salesCents: Cents;
  tipsCents: Cents;
}

export interface SalesBreakdownResult {
  byBucket: Record<PaymentBucket, BucketTotals>;
  cashCents: Cents;
  cardCents: Cents;
  transferCents: Cents;
  walletMpCents: Cents;
  deliveryPlatformPrepaidCents: Cents;
  deliveryPlatformCashCents: Cents;
  totalSalesCents: Cents;
  cashTipsCents: Cents;
  cardTipsCents: Cents;
  transferTipsCents: Cents;
  walletMpTipsCents: Cents;
  deliveryPlatformPrepaidTipsCents: Cents;
  deliveryPlatformCashTipsCents: Cents;
  totalTipsCents: Cents;
}

function createEmptyBuckets(): Record<PaymentBucket, BucketTotals> {
  return {
    CASH: { salesCents: 0, tipsCents: 0 },
    CARD: { salesCents: 0, tipsCents: 0 },
    TRANSFER: { salesCents: 0, tipsCents: 0 },
    WALLET_MP: { salesCents: 0, tipsCents: 0 },
    DELIVERY_PLATFORM_PREPAID: { salesCents: 0, tipsCents: 0 },
    DELIVERY_PLATFORM_CASH: { salesCents: 0, tipsCents: 0 },
  };
}

function finalizeBreakdown(byBucket: Record<PaymentBucket, BucketTotals>): SalesBreakdownResult {
  const totalSalesCents = PAYMENT_BUCKETS.reduce((s, b) => s + byBucket[b].salesCents, 0);
  const totalTipsCents = PAYMENT_BUCKETS.reduce((s, b) => s + byBucket[b].tipsCents, 0);

  return {
    byBucket,
    cashCents: byBucket.CASH.salesCents,
    cardCents: byBucket.CARD.salesCents,
    transferCents: byBucket.TRANSFER.salesCents,
    walletMpCents: byBucket.WALLET_MP.salesCents,
    deliveryPlatformPrepaidCents: byBucket.DELIVERY_PLATFORM_PREPAID.salesCents,
    deliveryPlatformCashCents: byBucket.DELIVERY_PLATFORM_CASH.salesCents,
    totalSalesCents: normalizeZero(totalSalesCents),
    cashTipsCents: byBucket.CASH.tipsCents,
    cardTipsCents: byBucket.CARD.tipsCents,
    transferTipsCents: byBucket.TRANSFER.tipsCents,
    walletMpTipsCents: byBucket.WALLET_MP.tipsCents,
    deliveryPlatformPrepaidTipsCents: byBucket.DELIVERY_PLATFORM_PREPAID.tipsCents,
    deliveryPlatformCashTipsCents: byBucket.DELIVERY_PLATFORM_CASH.tipsCents,
    totalTipsCents: normalizeZero(totalTipsCents),
  };
}

export function filterValidOrders<T extends { status?: string }>(orders: readonly T[]): T[] {
  return orders.filter((o) => o.status !== "CANCELLED");
}

export function calculateSalesBreakdown(orders: readonly OrderCashInput[]): SalesBreakdownResult {
  const byBucket = createEmptyBuckets();
  for (const order of filterValidOrders(orders)) {
    const bucket = resolvePaymentBucket(order.paymentMethod);
    byBucket[bucket].salesCents += assertCents(order.totalCents, "order.totalCents");
  }
  return finalizeBreakdown(byBucket);
}

export function calculatePaymentSalesBreakdown(
  payments: readonly PaymentCashInput[]
): SalesBreakdownResult {
  const byBucket = createEmptyBuckets();
  for (const payment of payments) {
    const bucket = resolvePaymentBucket(payment.method);
    byBucket[bucket].salesCents += assertCents(payment.amountCents, "payment.amountCents");
    byBucket[bucket].tipsCents += assertCents(payment.tipCents ?? 0, "payment.tipCents");
  }
  return finalizeBreakdown(byBucket);
}

export function calculateCashMovements(movements: readonly CashMovementInput[]): {
  incomeMovementsCents: Cents;
  expenseMovementsCents: Cents;
  netMovementsCents: Cents;
} {
  let incomeMovementsCents = 0;
  let expenseMovementsCents = 0;

  for (const m of movements) {
    const amount = assertCents(m.amountCents, "movement.amountCents");
    if (amount < 0) {
      throw new Error("El monto de un movimiento no puede ser negativo");
    }
    if (m.type === "INCOME" || m.type === "CASH_IN") {
      incomeMovementsCents += amount;
    } else {
      expenseMovementsCents += amount;
    }
  }

  return {
    incomeMovementsCents: normalizeZero(incomeMovementsCents),
    expenseMovementsCents: normalizeZero(expenseMovementsCents),
    netMovementsCents: normalizeZero(incomeMovementsCents - expenseMovementsCents),
  };
}

export interface ShiftCalculationInput {
  initialCashCents: Cents;
  orders?: readonly OrderCashInput[];
  payments?: readonly PaymentCashInput[];
  movements: readonly CashMovementInput[];
  includeDeliveryCashInDrawer?: boolean;
}

export interface ExpectedCashSummary extends SalesBreakdownResult {
  initialCashCents: Cents;
  incomeMovementsCents: Cents;
  expenseMovementsCents: Cents;
  netMovementsCents: Cents;
  expectedCashCents: Cents;
}

export function calculateExpectedCash(input: ShiftCalculationInput): ExpectedCashSummary {
  const initial = assertCents(input.initialCashCents, "initialCashCents");
  if (initial < 0) {
    throw new Error("El fondo inicial de caja no puede ser negativo");
  }

  const sales = input.payments
    ? calculatePaymentSalesBreakdown(input.payments)
    : calculateSalesBreakdown(input.orders ?? []);
  const movs = calculateCashMovements(input.movements);

  const deliveryCashContribution = input.includeDeliveryCashInDrawer
    ? sales.deliveryPlatformCashCents + sales.deliveryPlatformCashTipsCents
    : 0;

  const expectedCashCents = normalizeZero(
    initial +
      sales.cashCents +
      sales.cashTipsCents +
      deliveryCashContribution +
      movs.incomeMovementsCents -
      movs.expenseMovementsCents
  );

  return {
    ...sales,
    initialCashCents: initial,
    incomeMovementsCents: movs.incomeMovementsCents,
    expenseMovementsCents: movs.expenseMovementsCents,
    netMovementsCents: movs.netMovementsCents,
    expectedCashCents,
  };
}

export type DiscrepancyStatus = "BALANCED" | "SURPLUS" | "SHORTAGE";

export interface ShiftDiscrepancyResult {
  differenceCents: Cents;
  status: DiscrepancyStatus;
  label: string;
  requiresManagerOverride: boolean;
}

export function calculateShiftDiscrepancy(
  expectedCashCents: Cents,
  actualCashCents: Cents,
  maxClosingDiffCents?: Cents | null
): ShiftDiscrepancyResult {
  const expected = assertCents(expectedCashCents, "expectedCashCents");
  const actual = assertCents(actualCashCents, "actualCashCents");
  if (actual < 0) {
    throw new Error("El efectivo contado no puede ser negativo");
  }

  const differenceCents = normalizeZero(actual - expected);
  const requiresManagerOverride =
    maxClosingDiffCents !== undefined &&
    maxClosingDiffCents !== null &&
    Math.abs(differenceCents) > assertNonNegativeCents(maxClosingDiffCents, "maxClosingDiffCents");

  if (differenceCents === 0) {
    return {
      differenceCents: 0,
      status: "BALANCED",
      label: "Cuadrado",
      requiresManagerOverride,
    };
  }
  if (differenceCents > 0) {
    return {
      differenceCents,
      status: "SURPLUS",
      label: "Sobrante",
      requiresManagerOverride,
    };
  }
  return {
    differenceCents,
    status: "SHORTAGE",
    label: "Faltante",
    requiresManagerOverride,
  };
}

export function validateOpenShift(input: {
  initialCashCents: Cents;
  hasExistingOpenShift: boolean;
}): { isValid: boolean; error?: string } {
  if (input.hasExistingOpenShift) {
    return {
      isValid: false,
      error: "Ya existe un turno de caja abierto para esta terminal. Debes cerrarlo antes de iniciar otro.",
    };
  }
  if (assertCents(input.initialCashCents, "initialCashCents") < 0) {
    return { isValid: false, error: "El fondo inicial no puede ser negativo" };
  }
  return { isValid: true };
}

export function validateCloseShift(input: {
  shiftStatus: ShiftStatus;
  actualCashCents: Cents;
  draftOrdersCount?: number;
}): { isValid: boolean; error?: string } {
  if (input.shiftStatus !== "OPEN" && input.shiftStatus !== "CLOSING_CONTROL") {
    return { isValid: false, error: "El turno ya se encuentra cerrado" };
  }
  if ((input.draftOrdersCount ?? 0) > 0) {
    return {
      isValid: false,
      error: "No puedes cerrar el turno mientras existan órdenes abiertas pendientes de cobro",
    };
  }
  if (assertCents(input.actualCashCents, "actualCashCents") < 0) {
    return { isValid: false, error: "El monto en efectivo contado no puede ser negativo" };
  }
  return { isValid: true };
}

export function validateCashMovement(input: {
  type: CashMovementType;
  amountCents: Cents;
  reason: string;
}): { isValid: boolean; error?: string } {
  if (!CashMovementTypeSchema.safeParse(input.type).success) {
    return { isValid: false, error: "Tipo de movimiento inválido" };
  }
  if (assertCents(input.amountCents, "amountCents") <= 0) {
    return { isValid: false, error: "El monto del movimiento debe ser mayor a cero" };
  }
  if (!input.reason || !input.reason.trim()) {
    return { isValid: false, error: "El motivo o justificación del movimiento es obligatorio" };
  }
  return { isValid: true };
}

export function formatShiftDiscrepancy(differenceCents: Cents): string {
  const safe = assertCents(differenceCents, "differenceCents");
  if (safe === 0) {
    return `${formatCentsToMxn(0)} (Cuadrado)`;
  }
  if (safe > 0) {
    return `${formatCentsToMxn(safe, { showPlusSign: true })} (Sobrante)`;
  }
  return `${formatCentsToMxn(safe)} (Faltante)`;
}
