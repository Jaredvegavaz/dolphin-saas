import { z } from "zod";
import { restaurantFeatureSchema } from "@/lib/restaurant-features";
import { POSTAL_CODE_REGEX, TaxZoneInputSchema } from "./onboarding";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null);

export const updateBranchSettingsSchema = z.object({
  organizationName: z
    .string()
    .trim()
    .min(2, "Escribe el nombre de tu restaurante")
    .max(80, "Usa un nombre de 80 letras o menos"),
  name: z
    .string()
    .trim()
    .min(2, "Escribe el nombre de la sucursal")
    .max(80, "Usa un nombre de 80 letras o menos"),
  phone: optionalText(24, "El teléfono es demasiado largo"),
  address: optionalText(200, "La dirección es demasiado larga"),
  postalCode: z.string().trim().regex(POSTAL_CODE_REGEX, "El código postal tiene 5 números"),
  taxZone: TaxZoneInputSchema,
});

export type UpdateBranchSettingsInput = z.input<typeof updateBranchSettingsSchema>;

export const TICKET_TEXT_MAX = 160;

export const updateTicketSettingsSchema = z.object({
  ticketHeader: optionalText(TICKET_TEXT_MAX, "El texto de arriba es demasiado largo"),
  ticketFooter: optionalText(TICKET_TEXT_MAX, "El texto de abajo es demasiado largo"),
});

export type UpdateTicketSettingsInput = z.input<typeof updateTicketSettingsSchema>;

export const TIP_PRESET_COUNT = 3;

export const updateRegisterSettingsSchema = z.object({
  registerId: z.string().trim().min(1),
  name: z
    .string()
    .trim()
    .min(2, "Escribe el nombre de la caja")
    .max(40, "Usa un nombre de 40 letras o menos"),
  tipPercents: z
    .array(
      z
        .number({ message: "Escribe las propinas en porcentaje, sin decimales" })
        .int("Escribe las propinas sin decimales")
        .min(1, "La propina más baja es 1%")
        .max(50, "La propina más alta es 50%"),
    )
    .length(TIP_PRESET_COUNT, "Escribe las tres propinas"),
  maxClosingDiffCents: z
    .number({ message: "Escribe la diferencia permitida en pesos" })
    .int()
    .min(0, "La diferencia permitida no puede ser negativa")
    .max(1_000_000, "La diferencia permitida es demasiado alta"),
  voidNeedsManager: z.boolean(),
  maxSoloDiscountPercent: z
    .number({ message: "Escribe hasta qué descuento da la caja sola" })
    .int("Escribe el descuento sin decimales")
    .min(0, "El descuento no puede ser negativo")
    .max(100, "El descuento más alto es 100%"),
});

export type UpdateRegisterSettingsInput = z.infer<typeof updateRegisterSettingsSchema>;

/** What the owner chooses; the register and the SAT code follow from it. */
export const PAYMENT_KINDS = {
  CASH: { label: "Efectivo", bucket: "CASH", satFormaPagoCode: "01" },
  CARD_CREDIT: { label: "Tarjeta de crédito", bucket: "CARD", satFormaPagoCode: "04" },
  CARD_DEBIT: { label: "Tarjeta de débito", bucket: "CARD", satFormaPagoCode: "28" },
  TRANSFER: { label: "Transferencia", bucket: "TRANSFER", satFormaPagoCode: "03" },
  VOUCHER: { label: "Vales de despensa", bucket: "CARD", satFormaPagoCode: "08" },
  WALLET: { label: "Mercado Pago", bucket: "WALLET_MP", satFormaPagoCode: "31" },
  PLATFORM: {
    label: "App de reparto (ya pagado)",
    bucket: "DELIVERY_PLATFORM_PREPAID",
    satFormaPagoCode: "31",
  },
} as const;

export type PaymentKind = keyof typeof PAYMENT_KINDS;

const PAYMENT_KIND_IDS = [
  "CASH",
  "CARD_CREDIT",
  "CARD_DEBIT",
  "TRANSFER",
  "VOUCHER",
  "WALLET",
  "PLATFORM",
] as const satisfies readonly PaymentKind[];

const paymentMethodName = z
  .string()
  .trim()
  .min(2, "Escribe el nombre de la forma de pago")
  .max(40, "Usa un nombre de 40 letras o menos");

export const createPaymentMethodSchema = z.object({
  kind: z.enum(PAYMENT_KIND_IDS),
  name: paymentMethodName,
});

export type CreatePaymentMethodInput = z.infer<typeof createPaymentMethodSchema>;

export const updatePaymentMethodSchema = z.object({
  id: z.string().trim().min(1),
  name: paymentMethodName,
  isActive: z.boolean(),
});

export type UpdatePaymentMethodInput = z.infer<typeof updatePaymentMethodSchema>;

export const setRestaurantFeatureSchema = z.object({
  feature: restaurantFeatureSchema,
  inUse: z.boolean(),
});

export type SetRestaurantFeatureInput = z.infer<typeof setRestaurantFeatureSchema>;
