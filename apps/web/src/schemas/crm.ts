import { toCentsFromPesos } from "@dolphin/domain";
import { z } from "zod";

export const CUSTOMER_SEGMENT_KEYS = [
  "all",
  "vip",
  "frequent",
  "birthdayMonth",
  "inactive30d",
] as const;

export type CustomerSegmentKey = (typeof CUSTOMER_SEGMENT_KEYS)[number];

export const VIP_SPEND_THRESHOLD_CENTS = 200_000;
export const FREQUENT_MIN_VISITS = 3;
export const INACTIVE_DAYS_THRESHOLD = 30;

export const COUPON_DISCOUNT_TYPES = ["PERCENT", "FIXED_CENTS"] as const;
export type CouponDiscountTypeValue = (typeof COUPON_DISCOUNT_TYPES)[number];

export const DELIVERY_PLATFORMS = ["RAPPI", "DIDI", "UBER"] as const;
export type DeliveryPlatform = (typeof DELIVERY_PLATFORMS)[number];

export function parsePesosToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!cleaned || !/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  try {
    return toCentsFromPesos(cleaned);
  } catch {
    return null;
  }
}

export function formatCentsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function parsePercentToBps(raw: string): number | null {
  const cleaned = raw.trim().replace(/[%\s]/g, "");
  if (!cleaned || !/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  try {
    return toCentsFromPesos(cleaned);
  } catch {
    return null;
  }
}

export function formatBpsToPercentInput(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(2);
}

/**
 * Normalizes Mexican 10-digit numbers or international E.164 strings into
 * `+...` canonical E.164 format. Returns `null` for empty strings and
 * `"__INVALID__"` when non-empty input cannot be normalized.
 */
export function normalizePhoneE164(
  raw?: string | null,
): string | null | "__INVALID__" {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const compact = trimmed.replace(/[\s().-]/g, "");
  if (/^\d{10}$/.test(compact)) {
    return `+52${compact}`;
  }
  if (/^52\d{10}$/.test(compact)) {
    return `+${compact}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(compact)) {
    return compact;
  }
  return "__INVALID__";
}

function normalizeOptionalEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeTags(raw: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    const clean = entry.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

const optionalDateStringSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || !Number.isNaN(Date.parse(val)), {
    message: "Fecha inválida",
  });

export const customerUpsertSchema = z.object({
  id: z.string().trim().min(1).optional(),
  fullName: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(120, "El nombre es demasiado largo"),
  phoneE164: z
    .string()
    .nullable()
    .optional()
    .transform((val, ctx) => {
      const normalized = normalizePhoneE164(val);
      if (normalized === "__INVALID__") {
        ctx.addIssue({
          code: "custom",
          message: "Teléfono inválido; usa 10 dígitos o formato +52XXXXXXXXXX",
        });
        return z.NEVER;
      }
      return normalized;
    }),
  email: z
    .string()
    .nullable()
    .optional()
    .transform((val) => normalizeOptionalEmail(val))
    .refine(
      (val) => val === null || z.string().email().safeParse(val).success,
      { message: "Correo electrónico inválido" },
    ),
  birthday: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null))
    .refine(
      (val) =>
        val === null ||
        (/^\d{4}-\d{2}-\d{2}$/.test(val) &&
          !Number.isNaN(Date.parse(`${val}T00:00:00.000Z`))),
      { message: "Fecha de nacimiento inválida (formato AAAA-MM-DD)" },
    ),
  preferredLocationId: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  loyaltyCardCode: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val.toUpperCase() : null)),
  tags: z
    .array(z.string().trim().min(1).max(32))
    .max(20, "Máximo 20 etiquetas por cliente")
    .default([])
    .transform(normalizeTags),
  marketingOptIn: z.boolean().default(false),
  notes: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres en notas")
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export type CustomerUpsertInput = z.input<typeof customerUpsertSchema>;
export type CustomerUpsertParsed = z.output<typeof customerUpsertSchema>;

export const adjustCustomerPointsSchema = z.object({
  customerId: z.string().trim().min(1, "Cliente requerido"),
  direction: z.enum(["ADD", "DEDUCT"]),
  points: z
    .number()
    .int("Los puntos deben ser un número entero")
    .min(1, "Ingresa al menos 1 punto")
    .max(1_000_000, "Máximo 1,000,000 puntos por ajuste"),
  reason: z
    .string()
    .trim()
    .min(3, "Indica el motivo del ajuste (mínimo 3 caracteres)")
    .max(200, "Máximo 200 caracteres"),
});

export type AdjustCustomerPointsInput = z.infer<typeof adjustCustomerPointsSchema>;

export const loyaltyProgramUpsertSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2, "Nombre mínimo de 2 caracteres").max(80, "Nombre máximo de 80 caracteres"),
  earnCentsPerPoint: z.number().int().min(100, "Mínimo $1.00 MXN por punto").max(10_000_000),
  redeemCentsPerPoint: z.number().int().min(1, "Mínimo $0.01 MXN por punto").max(1_000_000),
  minRedeemPoints: z.number().int().min(0).max(1_000_000),
  pointsExpiryDays: z
    .number()
    .int()
    .min(1, "La vigencia mínima es de 1 día")
    .max(3650, "La vigencia máxima es de 3650 días")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  isActive: z.boolean().default(true),
});

export type LoyaltyProgramUpsertInput = z.input<typeof loyaltyProgramUpsertSchema>;

export const loyaltyCouponUpsertSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    code: z
      .string()
      .trim()
      .min(3, "El código debe tener al menos 3 caracteres")
      .max(32, "El código no puede exceder 32 caracteres")
      .transform((val) => val.toUpperCase())
      .refine((val) => /^[A-Z0-9_-]+$/.test(val), {
        message: "Usa solo letras, números, guion (-) o guion bajo (_)",
      }),
    description: z
      .string()
      .trim()
      .max(240, "Máximo 240 caracteres")
      .nullable()
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    discountType: z.enum(COUPON_DISCOUNT_TYPES),
    discountValue: z.number().int("Debe ser un entero").min(1, "El valor del descuento debe ser mayor a 0"),
    minOrderCents: z.number().int().min(0).max(100_000_000).default(0),
    maxUses: z
      .number()
      .int()
      .min(1, "El límite de usos debe ser al menos 1")
      .max(1_000_000)
      .nullable()
      .optional()
      .transform((v) => v ?? null),
    startsAt: optionalDateStringSchema,
    endsAt: optionalDateStringSchema,
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.discountType === "PERCENT" && data.discountValue > 10_000) {
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "El descuento porcentual no puede superar el 100%",
      });
    }
    if (data.discountType === "FIXED_CENTS" && data.discountValue > 10_000_000) {
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "El descuento fijo es demasiado alto",
      });
    }
    if (data.startsAt && data.endsAt && Date.parse(data.endsAt) <= Date.parse(data.startsAt)) {
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "La fecha de fin debe ser posterior a la de inicio",
      });
    }
  });

export type LoyaltyCouponUpsertInput = z.input<typeof loyaltyCouponUpsertSchema>;
export type LoyaltyCouponUpsertParsed = z.output<typeof loyaltyCouponUpsertSchema>;

export const toggleLoyaltyCouponStatusSchema = z.object({
  id: z.string().trim().min(1),
  isActive: z.boolean(),
});

export type ToggleLoyaltyCouponStatusInput = z.infer<typeof toggleLoyaltyCouponStatusSchema>;

export const deliveryWebhookItemSchema = z.object({
  skuOrName: z.string().trim().min(1, "Platillo requerido").max(160),
  qty: z.number().positive("Cantidad debe ser mayor a 0").max(500),
  unitPriceCents: z.number().int().min(0).max(50_000_000),
  notes: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const deliveryWebhookPayloadSchema = z.object({
  platform: z.enum(DELIVERY_PLATFORMS),
  externalOrderId: z.string().trim().min(1, "externalOrderId requerido").max(120),
  customerName: z.string().trim().min(1, "customerName requerido").max(120),
  customerPhone: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  deliveryAddress: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  items: z.array(deliveryWebhookItemSchema).min(1, "El pedido debe incluir al menos un artículo").max(100),
  isPrepaid: z.boolean(),
});

export type DeliveryWebhookPayload = z.infer<typeof deliveryWebhookPayloadSchema>;

export function buildDeliveryOrderUuid(platform: DeliveryPlatform, externalOrderId: string): string {
  return `delivery:${platform}:${externalOrderId.trim()}`;
}

export interface CustomerSegmentSubject {
  totalSpendCents: number;
  totalVisits: number;
  birthdayIso: string | null;
  lastVisitAtIso: string | null;
}

function getMonthNumberInTimeZone(date: Date, timeZone: string): number {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "numeric",
  }).format(date);
  return Number(formatted);
}

export function matchesCustomerSegment(
  customer: CustomerSegmentSubject,
  segment: CustomerSegmentKey,
  now: Date = new Date(),
  timeZone = "America/Mexico_City",
): boolean {
  switch (segment) {
    case "all":
      return true;
    case "vip":
      return customer.totalSpendCents > VIP_SPEND_THRESHOLD_CENTS;
    case "frequent":
      return customer.totalVisits >= FREQUENT_MIN_VISITS;
    case "birthdayMonth": {
      if (!customer.birthdayIso) return false;
      const bDate = new Date(customer.birthdayIso);
      if (Number.isNaN(bDate.getTime())) return false;
      const currentMonth = getMonthNumberInTimeZone(now, timeZone);
      return bDate.getUTCMonth() + 1 === currentMonth;
    }
    case "inactive30d": {
      if (!customer.lastVisitAtIso) return false;
      const lastMs = Date.parse(customer.lastVisitAtIso);
      if (Number.isNaN(lastMs)) return false;
      const thresholdMs = INACTIVE_DAYS_THRESHOLD * 24 * 60 * 60 * 1000;
      return now.getTime() - lastMs > thresholdMs;
    }
  }
}
