import { z } from "zod";
import { FULL_DISCOUNT_BPS } from "@/lib/order-controls";

const id = (label: string) => z.string().trim().min(1, label);

const reasonSchema = z
  .string()
  .trim()
  .min(3, "Escribe el motivo")
  .max(200, "El motivo no debe exceder 200 caracteres");

/** Only shape: whether it belongs to a manager is checked on the server. */
export const managerPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4,8}$/, "El PIN lleva de 4 a 8 números")
  .nullish();

export const voidOrderLineSchema = z.object({
  orderId: id("Falta el pedido"),
  lineId: id("Falta el platillo"),
  /** Units that stay on the bill. */
  keepQty: z.number().finite().min(0).max(999).default(0),
  /** Asked for when the kitchen already had the dish. */
  reason: reasonSchema.nullish(),
  wasCooked: z.boolean().default(false),
  managerPin: managerPinSchema,
});

export const voidOrderAccountSchema = z.object({
  orderId: id("Falta el pedido"),
  reason: reasonSchema.nullish(),
  managerPin: managerPinSchema,
});

export const applyOrderDiscountSchema = z.object({
  orderId: id("Falta el pedido"),
  /** Null for every dish already on the bill. */
  lineId: id("Falta el platillo").nullable(),
  discountBps: z
    .number({ message: "Escribe el descuento" })
    .int()
    .min(0, "El descuento no puede ser negativo")
    .max(FULL_DISCOUNT_BPS, "El descuento más alto es 100%"),
  reason: reasonSchema.nullish(),
  managerPin: managerPinSchema,
});

export const changePaymentMethodSchema = z.object({
  paymentId: id("Falta el pago"),
  paymentMethodId: id("Elige la forma de pago"),
  reason: reasonSchema,
  managerPin: managerPinSchema,
});

export type ChangePaymentMethodInput = z.input<typeof changePaymentMethodSchema>;
export type VoidOrderLineInput = z.input<typeof voidOrderLineSchema>;
export type VoidOrderAccountInput = z.input<typeof voidOrderAccountSchema>;
export type ApplyOrderDiscountInput = z.input<typeof applyOrderDiscountSchema>;
