import { z } from "zod";
import { comboSelectionSchema, modifierSelectionSchema } from "./pos";

const nonEmptyId = (label = "ID requerido") => z.string().trim().min(1, label);

export const POSTAL_CODE_REGEX = /^\d{5}$/;
export const STOREFRONT_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const storefrontSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "El identificador debe tener al menos 2 caracteres")
  .max(80, "El identificador no debe exceder 80 caracteres")
  .regex(
    STOREFRONT_SLUG_REGEX,
    "Usa solo letras minúsculas, números y guiones (ej. casa-marea-roma)",
  );

export const postalCodeSchema = z
  .string()
  .trim()
  .regex(POSTAL_CODE_REGEX, "Ingresa un código postal válido de 5 dígitos");

export const storefrontConfigUpdateSchema = z.object({
  slug: storefrontSlugSchema,
  isPublished: z.boolean(),
  tagline: z
    .string()
    .trim()
    .max(160, "El lema no debe exceder 160 caracteres")
    .nullable()
    .optional(),
  pickupEnabled: z.boolean(),
  deliveryEnabled: z.boolean(),
  qrSelfOrderEnabled: z.boolean(),
  prepTimeMinutesDefault: z
    .number()
    .int("El tiempo de preparación debe ser un número entero")
    .min(5, "Mínimo 5 minutos")
    .max(180, "Máximo 180 minutos"),
});
export type StorefrontConfigUpdateInput = z.infer<
  typeof storefrontConfigUpdateSchema
>;

export const deliveryZoneUpsertSchema = z.object({
  id: nonEmptyId("Zona inválida").optional(),
  name: z
    .string()
    .trim()
    .min(2, "El nombre de la zona es obligatorio")
    .max(80, "El nombre no debe exceder 80 caracteres"),
  postalCodes: z
    .array(postalCodeSchema)
    .min(1, "Agrega al menos un código postal de 5 dígitos")
    .max(200, "Máximo 200 códigos postales por zona"),
  feeCents: z
    .number()
    .int("El costo de envío debe ser entero")
    .min(0, "El costo de envío no puede ser negativo")
    .max(100_000, "Costo de envío fuera de rango"),
  freeDeliveryOverCents: z
    .number()
    .int("El monto para envío gratis debe ser entero")
    .min(0, "El monto para envío gratis no puede ser negativo")
    .max(1_000_000)
    .nullable()
    .optional(),
  minOrderCents: z
    .number()
    .int("El pedido mínimo debe ser entero")
    .min(0, "El pedido mínimo no puede ser negativo")
    .max(1_000_000)
    .default(0),
  estimatedMinutes: z
    .number()
    .int()
    .min(5, "Mínimo 5 minutos")
    .max(240, "Máximo 240 minutos")
    .default(40),
  isActive: z.boolean().default(true),
});
export type DeliveryZoneUpsertInput = z.infer<typeof deliveryZoneUpsertSchema>;

export const deliveryZoneDeleteSchema = z.object({
  zoneId: nonEmptyId("Zona requerida"),
});
export type DeliveryZoneDeleteInput = z.infer<typeof deliveryZoneDeleteSchema>;

export const storefrontCartItemSchema = z
  .object({
    clientLineUuid: nonEmptyId("UUID de línea requerido"),
    menuItemId: nonEmptyId("Platillo requerido"),
    variantId: nonEmptyId("Variante inválida").nullable().optional(),
    qty: z
      .number()
      .int("La cantidad debe ser un número entero")
      .min(1, "La cantidad mínima es 1")
      .max(50, "Máximo 50 unidades por línea"),
    selectedModifiers: z.array(modifierSelectionSchema).default([]),
    comboSelections: z.array(comboSelectionSchema).default([]),
    kitchenNote: z.string().trim().max(240).nullable().optional(),
    customerNote: z.string().trim().max(240).nullable().optional(),
  })
  .strip();
export type StorefrontCartItemInput = z.infer<typeof storefrontCartItemSchema>;

export const checkPostalCodeSchema = z.object({
  slug: storefrontSlugSchema,
  postalCode: postalCodeSchema,
  itemsSubtotalCents: z.number().int().min(0).default(0),
});
export type CheckPostalCodeInput = z.infer<typeof checkPostalCodeSchema>;

export const validateStorefrontCouponSchema = z.object({
  slug: storefrontSlugSchema,
  code: z
    .string()
    .trim()
    .min(2, "Ingresa el código del cupón")
    .max(40, "Código demasiado largo")
    .transform((v) => v.toUpperCase()),
  items: z
    .array(storefrontCartItemSchema)
    .min(1, "Agrega al menos un platillo antes de aplicar un cupón")
    .max(60),
});
export type ValidateStorefrontCouponInput = z.infer<
  typeof validateStorefrontCouponSchema
>;

export const storefrontPaymentPreferenceSchema = z.enum([
  "PAY_AT_PICKUP",
  "PAY_ON_DELIVERY",
]);
export type StorefrontPaymentPreference = z.infer<
  typeof storefrontPaymentPreferenceSchema
>;

export const createStorefrontOrderSchema = z
  .object({
    slug: storefrontSlugSchema,
    clientOrderUuid: nonEmptyId("UUID de orden requerido"),
    serviceType: z.enum(["TAKEOUT", "DELIVERY"], {
      message: "Selecciona recoger en sucursal o entrega a domicilio",
    }),
    customerName: z
      .string()
      .trim()
      .min(2, "Ingresa tu nombre")
      .max(100, "Nombre demasiado largo"),
    customerPhone: z
      .string()
      .trim()
      .min(10, "Ingresa un teléfono de contacto a 10 dígitos")
      .max(25, "Teléfono inválido"),
    customerEmail: z
      .union([
        z.string().trim().email("Correo electrónico inválido").max(120),
        z.literal(""),
      ])
      .optional(),
    postalCode: z.string().trim().max(10).optional(),
    deliveryAddress: z.string().trim().max(240).optional(),
    deliveryNotes: z.string().trim().max(200).optional(),
    couponCode: z
      .string()
      .trim()
      .max(40)
      .transform((v) => v.toUpperCase())
      .optional(),
    paymentPreference: storefrontPaymentPreferenceSchema.optional(),
    items: z
      .array(storefrontCartItemSchema)
      .min(1, "Tu pedido debe incluir al menos un platillo")
      .max(60),
  })
  .strip()
  .superRefine((data, ctx) => {
    if (data.serviceType === "DELIVERY") {
      if (!data.postalCode || !POSTAL_CODE_REGEX.test(data.postalCode)) {
        ctx.addIssue({
          code: "custom",
          message: "Ingresa un código postal de 5 dígitos para envío a domicilio",
          path: ["postalCode"],
        });
      }
      if (!data.deliveryAddress || data.deliveryAddress.trim().length < 5) {
        ctx.addIssue({
          code: "custom",
          message: "Ingresa tu calle, número y colonia para entregar tu pedido",
          path: ["deliveryAddress"],
        });
      }
    }
  });
export type CreateStorefrontOrderInput = z.infer<
  typeof createStorefrontOrderSchema
>;

export const submitQrTableOrderSchema = z
  .object({
    slug: storefrontSlugSchema,
    qrIdentifier: nonEmptyId("Código QR de mesa inválido").max(120),
    clientRoundUuid: nonEmptyId("Identificador de ronda requerido"),
    customerName: z.string().trim().max(100).nullable().optional(),
    orderKitchenNote: z.string().trim().max(240).nullable().optional(),
    lines: z
      .array(storefrontCartItemSchema)
      .min(1, "Agrega al menos un platillo antes de enviar a cocina")
      .max(60),
  })
  .strip();
export type SubmitQrTableOrderInput = z.infer<
  typeof submitQrTableOrderSchema
>;

export const callWaiterFromQrSchema = z.object({
  slug: storefrontSlugSchema,
  qrIdentifier: nonEmptyId("Código QR de mesa inválido").max(120),
  note: z.string().trim().max(160).optional(),
});
export type CallWaiterFromQrInput = z.infer<typeof callWaiterFromQrSchema>;
