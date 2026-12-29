import { z } from "zod";
import { managerPinSchema } from "./order-adjustments";

const nonEmptyId = (label = "ID requerido") => z.string().trim().min(1, label);

// 1. Floor & Table schemas

export const tableShapeSchema = z.enum(["rect", "circle"], {
  message: "Forma de mesa inválida",
});

export const createFloorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre del salón debe tener al menos 2 caracteres")
    .max(50, "El nombre del salón no debe exceder 50 caracteres"),
  sequence: z.number().int().min(0).default(10),
  width: z.number().int().min(400).max(2400).default(960),
  height: z.number().int().min(300).max(1600).default(640),
});

export const createTableSchema = z.object({
  /** Null for the first table of a branch: its room is created with it. */
  floorId: nonEmptyId("Salón requerido").nullable(),
  name: z
    .string()
    .trim()
    .min(1, "El nombre de la mesa es obligatorio")
    .max(40, "El nombre de la mesa no debe exceder 40 caracteres"),
  tableNumber: z.number().int().min(1).max(999),
  seats: z.number().int().min(1).max(30).default(4),
  posX: z.number().int().min(0).max(2200).default(60),
  posY: z.number().int().min(0).max(1400).default(60),
  width: z.number().int().min(70).max(320).default(120),
  height: z.number().int().min(70).max(320).default(110),
  shape: tableShapeSchema.default("rect"),
});

export const updateTableLayoutSchema = z.object({
  tableId: nonEmptyId("Mesa requerida"),
  posX: z.number().int().min(0).max(2200),
  posY: z.number().int().min(0).max(1400),
  seats: z.number().int().min(1).max(30).optional(),
  name: z
    .string()
    .trim()
    .min(1, "El nombre de la mesa es obligatorio")
    .max(40, "El nombre de la mesa no debe exceder 40 caracteres")
    .optional(),
});

export const mergeTablesSchema = z
  .object({
    childTableId: nonEmptyId("Mesa secundaria requerida"),
    parentTableId: nonEmptyId("Mesa principal requerida"),
  })
  .refine((v) => v.childTableId !== v.parentTableId, {
    message: "No puedes unir una mesa consigo misma",
    path: ["childTableId"],
  });

export const unmergeTableSchema = z.object({
  tableId: nonEmptyId("Mesa requerida"),
});

// 2. Order & Line schemas

export const posServiceTypeSchema = z.enum(["DINE_IN", "TAKEOUT", "DELIVERY"], {
  message: "Tipo de servicio inválido",
});

export const openOrCreateOrderSchema = z.object({
  serviceType: posServiceTypeSchema,
  /** Asked for on DINE_IN by the action, unless the restaurant works without tables. */
  tableId: z.string().trim().min(1, "Selecciona una mesa").nullable().optional(),
  guestCount: z.number().int().min(1).max(100).default(1),
  pricelistId: nonEmptyId("Lista de precios inválida").nullable().optional(),
  customerName: z.string().trim().max(100).nullable().optional(),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  clientUuid: nonEmptyId("UUID de cliente inválido").optional(),
});

export const updateOrderContextSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
  serviceType: posServiceTypeSchema.optional(),
  tableId: z.string().trim().min(1, "Selecciona una mesa").nullable().optional(),
  guestCount: z.number().int().min(1).max(100).optional(),
  pricelistId: nonEmptyId("Lista de precios inválida").nullable().optional(),
  customerName: z.string().trim().max(100).nullable().optional(),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  kitchenNote: z.string().trim().max(300).nullable().optional(),
  hasAllergy: z.boolean().optional(),
});

export const modifierSelectionSchema = z.object({
  groupId: nonEmptyId("Grupo de opciones requerido"),
  optionId: nonEmptyId("Elige una opción"),
  customText: z.string().trim().max(120).optional(),
});

export const comboSelectionSchema = z.object({
  groupId: nonEmptyId("Grupo de combo requerido"),
  comboItemId: nonEmptyId("Elemento de combo requerido"),
  menuItemId: nonEmptyId("Platillo de combo requerido"),
  selectedModifiers: z.array(modifierSelectionSchema).default([]),
});

export const addOrderItemSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
  menuItemId: nonEmptyId("Platillo requerido"),
  variantId: nonEmptyId("Variante inválida").nullable().optional(),
  orderCourseId: nonEmptyId("Tiempo inválido").nullable().optional(),
  qty: z.number().finite().positive().max(999),
  selectedModifiers: z.array(modifierSelectionSchema).default([]),
  comboSelections: z.array(comboSelectionSchema).default([]),
  kitchenNote: z.string().trim().max(240).nullable().optional(),
  customerNote: z.string().trim().max(240).nullable().optional(),
  clientUuid: nonEmptyId("UUID de línea inválido").optional(),
});

export const updateOrderLineSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
  lineId: nonEmptyId("Línea requerida"),
  qty: z.number().finite().min(0).max(999).optional(),
  kitchenNote: z.string().trim().max(240).nullable().optional(),
  orderCourseId: nonEmptyId("Tiempo inválido").nullable().optional(),
});

export const createOrderCourseSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
  name: z
    .string()
    .trim()
    .min(1, "El nombre del tiempo es obligatorio")
    .max(40, "El nombre del tiempo no debe exceder 40 caracteres"),
});

export const fireCourseSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
  courseId: nonEmptyId("Tiempo requerido"),
});

export const sendKitchenDeltaSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
});

export const requestPreBillSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
});

// 3. Split, Checkout & Refund schemas

export const splitBillEqualSchema = z.object({
  mode: z.literal("EQUAL"),
  orderId: nonEmptyId("Falta el pedido"),
  parts: z.number().int().min(2).max(20),
});

export const splitBillByItemsSchema = z.object({
  mode: z.literal("BY_ITEMS"),
  orderId: nonEmptyId("Falta el pedido"),
  selectedLineIds: z.array(nonEmptyId("Línea inválida")).min(1),
});

export const splitBillCustomSchema = z.object({
  mode: z.literal("CUSTOM"),
  orderId: nonEmptyId("Falta el pedido"),
  allocations: z
    .array(
      z.object({
        label: z.string().trim().max(40).optional(),
        amountCents: z.number().int().positive(),
      }),
    )
    .min(2),
});

export const splitBillSchema = z.discriminatedUnion("mode", [
  splitBillEqualSchema,
  splitBillByItemsSchema,
  splitBillCustomSchema,
]);

export const checkoutPaymentEntrySchema = z.object({
  paymentMethodId: nonEmptyId("Método de pago requerido"),
  amountCents: z.number().int().positive(),
  tipCents: z.number().int().min(0).default(0),
  tenderedCents: z.number().int().min(0).nullable().optional(),
  reference: z.string().trim().max(80).nullable().optional(),
  /** Same value on every retry of one payment, so it is registered only once. */
  clientPaymentUuid: z.string().trim().min(8).max(80).optional(),
});

/** What the device that charges can print, so its ticket comes out there and only there. */
export const receiptDeviceSchema = z.object({
  deviceId: z.string().trim().max(80).nullable().default(null),
  /** Printers connected to that device. */
  printerIds: z.array(nonEmptyId()).max(50),
  /** Set to print every ticket itself, with whatever printer its system has. */
  printsReceipts: z.boolean(),
});

export const settleOrderSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
  /** Empty only to close a bill that costs nothing, such as a courtesy. */
  payments: z.array(checkoutPaymentEntrySchema),
  allowPartial: z.boolean().default(false),
  device: receiptDeviceSchema.optional(),
  /** Hour of a charge made without internet and registered later. */
  takenAtIso: z.iso.datetime().optional(),
});

/** A charge the register saved on the device while there was no internet. */
export const offlineSaleSchema = z.object({
  /** Same value on every retry, so the sale is registered once. */
  id: z.string().trim().min(8).max(80),
  locationId: nonEmptyId("Falta la sucursal"),
  /** Null when the account was born without internet, with `items` as its dishes. */
  orderId: nonEmptyId("Falta el pedido").nullable(),
  title: z.string().trim().max(120),
  personName: z.string().trim().max(120),
  takenAtIso: z.iso.datetime(),
  /** What the register showed as owed, before the tip. */
  billCents: z.number().int().min(0),
  items: z.array(addOrderItemSchema.omit({ orderId: true })).max(200),
  payments: z.array(checkoutPaymentEntrySchema).min(1),
});

export const refundLineInputSchema = z.object({
  originalLineId: nonEmptyId("Línea original requerida"),
  qty: z.number().finite().positive().max(999),
});

export const createRefundOrderSchema = z.object({
  originalOrderId: nonEmptyId("Falta el pedido original"),
  paymentMethodId: nonEmptyId("Método de pago requerido"),
  reason: z
    .string()
    .trim()
    .min(3, "Indica el motivo del reembolso")
    .max(240, "El motivo no debe exceder 240 caracteres"),
  managerPin: managerPinSchema,
  lines: z.array(refundLineInputSchema).min(1),
});

// 4. Pure domain-bridge helpers

const QTY_EPSILON = 0.0001;

function roundQty4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** Returns true if setting `childTableId`'s parent to `parentTableId` creates a cycle. */
export function detectTableMergeCycle(
  childTableId: string,
  parentTableId: string,
  parentByTableId: ReadonlyMap<string, string | null>,
): boolean {
  if (childTableId === parentTableId) return true;
  const visited = new Set<string>([childTableId]);
  let current: string | null = parentTableId;
  while (current !== null) {
    if (visited.has(current)) return true;
    visited.add(current);
    current = parentByTableId.get(current) ?? null;
  }
  return false;
}

export interface KitchenDeltaLineInput {
  id: string;
  productNameSnapshot: string;
  qty: number;
  modifiersText: string | null;
  kitchenNote: string | null;
}

export interface KitchenDeltaEntry {
  orderLineId: string;
  productNameSnapshot: string;
  deltaQty: number;
  isCancellation: boolean;
  modifiersText: string | null;
  note: string | null;
}

export interface KitchenLineDeltasResult {
  deltas: KitchenDeltaEntry[];
  hasDeltas: boolean;
}

/** Computes net kitchen prep deltas (`qty - sentQty`) ignoring floating-point noise < 0.0001. */
export function computeKitchenLineDeltas(
  lines: ReadonlyArray<KitchenDeltaLineInput>,
  sentQtyByLineId: ReadonlyMap<string, number>,
): KitchenLineDeltasResult {
  const deltas: KitchenDeltaEntry[] = [];
  for (const line of lines) {
    const sent = sentQtyByLineId.get(line.id) ?? 0;
    const rawDelta = line.qty - sent;
    if (Math.abs(rawDelta) < QTY_EPSILON) continue;
    const rounded = roundQty4(rawDelta);
    if (Math.abs(rounded) < QTY_EPSILON) continue;
    deltas.push({
      orderLineId: line.id,
      productNameSnapshot: line.productNameSnapshot,
      deltaQty: rounded,
      isCancellation: rounded < 0,
      modifiersText: line.modifiersText,
      note: line.kitchenNote,
    });
  }
  return { deltas, hasDeltas: deltas.length > 0 };
}

/** Returns remaining refundable quantity per original order line ID, rounded to 4 decimals. */
export function computeOrderRefundCaps(
  originalLines: ReadonlyArray<{ id: string; qty: number }>,
  existingRefundLines: ReadonlyArray<{ refundedOrderLineId: string | null; qty: number }>,
): Map<string, number> {
  const refundedByLineId = new Map<string, number>();
  for (const refundLine of existingRefundLines) {
    const targetId = refundLine.refundedOrderLineId;
    if (!targetId) continue;
    const prev = refundedByLineId.get(targetId) ?? 0;
    refundedByLineId.set(targetId, prev + Math.abs(refundLine.qty));
  }
  const caps = new Map<string, number>();
  for (const orig of originalLines) {
    const refundedSoFar = refundedByLineId.get(orig.id) ?? 0;
    caps.set(orig.id, roundQty4(Math.max(0, orig.qty - refundedSoFar)));
  }
  return caps;
}

// Inferred input/output types
export type TableShapeInput = z.infer<typeof tableShapeSchema>;
export type CreateFloorInput = z.infer<typeof createFloorSchema>;
export type CreateTableInput = z.infer<typeof createTableSchema>;
export type UpdateTableLayoutInput = z.infer<typeof updateTableLayoutSchema>;
export type MergeTablesInput = z.infer<typeof mergeTablesSchema>;
export type UnmergeTableInput = z.infer<typeof unmergeTableSchema>;
export type OpenOrCreateOrderInput = z.infer<typeof openOrCreateOrderSchema>;
export type UpdateOrderContextInput = z.infer<typeof updateOrderContextSchema>;
export type ModifierSelectionInput = z.infer<typeof modifierSelectionSchema>;
export type ComboSelectionInput = z.infer<typeof comboSelectionSchema>;
export type AddOrderItemInput = z.infer<typeof addOrderItemSchema>;
export type UpdateOrderLineInput = z.infer<typeof updateOrderLineSchema>;
export type CreateOrderCourseInput = z.infer<typeof createOrderCourseSchema>;
export type FireCourseInput = z.infer<typeof fireCourseSchema>;
export type SendKitchenDeltaInput = z.infer<typeof sendKitchenDeltaSchema>;
export type RequestPreBillInput = z.infer<typeof requestPreBillSchema>;
export type SplitBillInput = z.infer<typeof splitBillSchema>;
export type CheckoutPaymentEntryInput = z.infer<typeof checkoutPaymentEntrySchema>;
export type ReceiptDeviceInput = z.infer<typeof receiptDeviceSchema>;
export type SettleOrderInput = z.infer<typeof settleOrderSchema>;
export type OfflineSaleInput = z.infer<typeof offlineSaleSchema>;
export type RefundLineInput = z.infer<typeof refundLineInputSchema>;
export type CreateRefundOrderInput = z.infer<typeof createRefundOrderSchema>;
