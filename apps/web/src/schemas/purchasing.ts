import { toCentsFromPesos, toDecimal } from "@dolphin/domain";
import { z } from "zod";

export const PURCHASE_ORDER_STATES = [
  "DRAFT",
  "SENT",
  "CONFIRMED",
  "PARTIAL",
  "RECEIVED",
  "BILLED",
  "CANCELLED",
] as const;

export const FILTERABLE_PO_STATES = [
  "ALL",
  "DRAFT",
  "SENT",
  "CONFIRMED",
  "PARTIAL",
  "RECEIVED",
  "CANCELLED",
] as const;

export type PurchaseOrderStateValue = (typeof PURCHASE_ORDER_STATES)[number];
export type FilterablePoState = (typeof FILTERABLE_PO_STATES)[number];

const QTY_INPUT_REGEX = /^\d+(?:\.\d{1,4})?$/;
const PESOS_INPUT_REGEX = /^\d+(?:\.\d{1,2})?$/;
const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

const idString = z.string().trim().min(1, "Identificador requerido");
const centsInt = z
  .number()
  .int("El monto debe ser entero en centavos")
  .min(0, "El monto no puede ser negativo")
  .max(100_000_000, "El monto excede el límite permitido");

function optionalTrimmed(max: number) {
  return z
    .string()
    .nullable()
    .optional()
    .transform((val) => {
      const trimmed = typeof val === "string" ? val.trim() : "";
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((val) => val === null || val.length <= max, {
      message: `No debe exceder ${max} caracteres`,
    });
}

function normalizeNumericString(raw: string | number): string {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw.toString() : "";
  }
  return raw.trim().replace(/[,\s]/g, "");
}

/** Validates and normalizes a strictly positive quantity string to 4 decimals. */
export function parsePositiveQtyString(raw: string | number): string | null {
  const normalized = normalizeNumericString(raw);
  if (!normalized || !QTY_INPUT_REGEX.test(normalized)) return null;
  try {
    const dec = toDecimal(normalized);
    if (!dec.isFinite() || dec.lte(0) || dec.gt(1_000_000)) return null;
    return dec.toFixed(4);
  } catch {
    return null;
  }
}

/** Validates and normalizes a non-negative quantity string to 4 decimals. */
export function parseNonNegativeQtyString(raw: string | number): string | null {
  const normalized = normalizeNumericString(raw);
  if (!normalized || !QTY_INPUT_REGEX.test(normalized)) return null;
  try {
    const dec = toDecimal(normalized);
    if (!dec.isFinite() || dec.lt(0) || dec.gt(1_000_000)) return null;
    return dec.toFixed(4);
  } catch {
    return null;
  }
}

/** Converts non-negative MXN pesos string/number to integer cents via `@dolphin/domain`. */
export function parsePesosToCents(raw: string | number): number | null {
  const normalized =
    typeof raw === "number"
      ? Number.isFinite(raw)
        ? raw.toString()
        : ""
      : raw.trim().replace(/[$,\s]/g, "");
  if (!normalized || !PESOS_INPUT_REGEX.test(normalized)) return null;
  try {
    const cents = toCentsFromPesos(normalized);
    return cents >= 0 && cents <= 100_000_000 ? cents : null;
  } catch {
    return null;
  }
}

export function formatCentsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

const positiveQtySchema = z
  .union([z.string(), z.number()])
  .transform((val, ctx) => {
    const parsed = parsePositiveQtyString(val);
    if (parsed === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Ingresa una cantidad válida mayor a 0 (máx. 4 decimales)",
      });
      return z.NEVER;
    }
    return parsed;
  });

const nonNegativeQtySchema = z
  .union([z.string(), z.number()])
  .transform((val, ctx) => {
    const parsed = parseNonNegativeQtyString(val);
    if (parsed === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Ingresa una cantidad válida mayor o igual a 0",
      });
      return z.NEVER;
    }
    return parsed;
  });

const optionalRfcSchema = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    const trimmed = typeof val === "string" ? val.trim().toUpperCase() : "";
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine((val) => val === null || RFC_REGEX.test(val), {
    message: "RFC inválido (debe tener 12 o 13 caracteres válidos)",
  });

const optionalEmailSchema = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    const trimmed = typeof val === "string" ? val.trim().toLowerCase() : "";
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine(
    (val) => val === null || z.string().email().safeParse(val).success,
    { message: "Correo electrónico inválido" },
  );

export const supplierUpsertSchema = z.object({
  id: idString.optional(),
  name: z
    .string()
    .trim()
    .min(2, "El nombre del proveedor debe tener al menos 2 caracteres")
    .max(120, "El nombre no debe exceder 120 caracteres"),
  taxId: optionalRfcSchema,
  email: optionalEmailSchema,
  phone: optionalTrimmed(30),
  paymentDays: z
    .number()
    .int("Los días de crédito deben ser enteros")
    .min(0, "Los días de crédito no pueden ser negativos")
    .max(365, "Máximo 365 días de crédito"),
  leadDays: z
    .number()
    .int("El tiempo de entrega debe ser entero")
    .min(0, "El tiempo de entrega no puede ser negativo")
    .max(90, "Máximo 90 días de entrega"),
  notes: optionalTrimmed(500),
  isActive: z.boolean().default(true),
});

export const toggleSupplierActiveSchema = z.object({
  id: idString,
  isActive: z.boolean(),
});

export const supplierPriceUpsertSchema = z.object({
  id: idString.optional(),
  supplierId: idString,
  itemId: idString,
  purchaseUomId: idString,
  locationId: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  vendorSku: optionalTrimmed(60),
  minQty: positiveQtySchema,
  unitPriceCents: centsInt,
  leadDays: z
    .number()
    .int("El tiempo de entrega debe ser entero")
    .min(0, "El tiempo de entrega no puede ser negativo")
    .max(90, "Máximo 90 días de entrega"),
  priority: z
    .number()
    .int("La prioridad debe ser entera")
    .min(1, "La prioridad mínima es 1")
    .max(99, "La prioridad máxima es 99"),
});

export const deleteSupplierPriceSchema = z.object({
  id: idString,
});

export const generateReorderPosSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: idString,
        supplierId: idString,
        purchaseUomId: idString,
        qty: positiveQtySchema,
        unitPriceCents: centsInt,
        notes: optionalTrimmed(240),
      }),
    )
    .min(1, "Selecciona al menos un insumo para generar órdenes de compra"),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: idString,
  expectedAt: optionalTrimmed(40),
  vendorRef: optionalTrimmed(80),
  notes: optionalTrimmed(500),
  lines: z
    .array(
      z.object({
        itemId: idString,
        purchaseUomId: idString,
        orderedQty: positiveQtySchema,
        unitPriceCents: centsInt,
        taxRateBps: z
          .number()
          .int("La tasa fiscal debe ser entera en puntos base")
          .min(0, "La tasa fiscal no puede ser negativa")
          .max(10_000, "La tasa fiscal no puede exceder 100%")
          .default(0),
      }),
    )
    .min(1, "Agrega al menos un insumo a la orden de compra"),
});

export const transitionPurchaseOrderSchema = z.object({
  purchaseOrderId: idString,
  vendorRef: optionalTrimmed(80).optional(),
  expectedAt: optionalTrimmed(40).optional(),
  notes: optionalTrimmed(500).optional(),
});

export const postGoodsReceiptSchema = z
  .object({
    purchaseOrderId: idString,
    destZoneId: idString,
    deliveryNoteRef: optionalTrimmed(80),
    closePartial: z.boolean().default(false),
    lines: z
      .array(
        z.object({
          purchaseOrderLineId: idString,
          receivedQty: nonNegativeQtySchema,
          unitCostCents: centsInt,
        }),
      )
      .min(1, "Incluye al menos una línea de recepción"),
  })
  .superRefine((val, ctx) => {
    const seen = new Set<string>();
    for (const line of val.lines) {
      if (seen.has(line.purchaseOrderLineId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Línea duplicada en la recepción",
          path: ["lines"],
        });
        return;
      }
      seen.add(line.purchaseOrderLineId);
    }

    const hasPositive = val.lines.some((line) =>
      toDecimal(line.receivedQty).gt(0),
    );
    if (!hasPositive) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Captura al menos una cantidad recibida mayor a 0",
        path: ["lines"],
      });
    }
  });

export type SupplierUpsertInput = z.input<typeof supplierUpsertSchema>;
export type ToggleSupplierActiveInput = z.input<typeof toggleSupplierActiveSchema>;
export type SupplierPriceUpsertInput = z.input<typeof supplierPriceUpsertSchema>;
export type DeleteSupplierPriceInput = z.input<typeof deleteSupplierPriceSchema>;
export type GenerateReorderPosInput = z.input<typeof generateReorderPosSchema>;
export type CreatePurchaseOrderInput = z.input<typeof createPurchaseOrderSchema>;
export type TransitionPurchaseOrderInput = z.input<typeof transitionPurchaseOrderSchema>;
export type PostGoodsReceiptInput = z.input<typeof postGoodsReceiptSchema>;
