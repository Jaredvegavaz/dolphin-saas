import { toCentsFromPesos } from "@dolphin/domain";
import { z } from "zod";

export const IMAGE_URL_MAX_BYTES = 8 * 1024;
export const MENU_ITEM_TYPES = ["CONSUMABLE", "SERVICE", "COMBO"] as const;
export const MODIFIER_SELECTION_TYPES = ["SINGLE", "MULTI"] as const;
export const SNOOZE_DURATIONS = ["2h", "end_of_day", "indefinite"] as const;
export const TAX_CATEGORIES = ["IVA", "IEPS", "ISH", "OTHER"] as const;
export const SAT_FACTOR_TYPES = ["TASA", "CUOTA", "EXENTO"] as const;
export const PRICELIST_SCOPES = ["ALL", "CATEGORY", "ITEM", "VARIANT"] as const;
export const PRICELIST_COMPUTE_TYPES = ["FIXED", "PERCENT_DISCOUNT"] as const;
export const CATEGORY_COLOR_TOKENS = ["amber", "teal", "coral", "sky", "rose", "sage"] as const;

export type SnoozeDuration = (typeof SNOOZE_DURATIONS)[number];
export type CategoryColorToken = (typeof CATEGORY_COLOR_TOKENS)[number];

export const MenuItemTypeInputSchema = z.enum(MENU_ITEM_TYPES, { message: "Tipo de producto inválido" });
export const ModifierSelectionTypeInputSchema = z.enum(MODIFIER_SELECTION_TYPES, { message: "Tipo de selección inválido" });
export const SnoozeDurationSchema = z.enum(SNOOZE_DURATIONS, { message: "Duración inválida" });
export const TaxCategoryInputSchema = z.enum(TAX_CATEGORIES, { message: "Categoría fiscal inválida" });
export const SatFactorTypeSchema = z.enum(SAT_FACTOR_TYPES, { message: "Factor SAT inválido" });
export const PricelistScopeInputSchema = z.enum(PRICELIST_SCOPES, { message: "Alcance de regla inválido" });
export const PricelistComputeTypeInputSchema = z.enum(PRICELIST_COMPUTE_TYPES, { message: "Tipo de cálculo inválido" });

const PESOS_INPUT_REGEX = /^\d+(?:\.\d{1,2})?$/;
const utf8Encoder = new TextEncoder();

export function utf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).length;
}

/** Converts non-negative MXN pesos string/number to integer cents via `@dolphin/domain`. */
export function parsePesosToCents(raw: string | number): number | null {
  const normalized =
    typeof raw === "number"
      ? Number.isFinite(raw) ? raw.toString() : ""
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

/** Validates `imageUrl`: allows empty, `https://...`, or `/...`; blocks `http://`, `//`, `data:` and >8KB payloads. */
export function isValidCatalogImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return true;
  if (utf8ByteLength(trimmed) > IMAGE_URL_MAX_BYTES) return false;
  if (trimmed.startsWith("data:") || /\s/.test(trimmed)) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//") && !trimmed.includes("..");
  try {
    return new URL(trimmed).protocol === "https:";
  } catch {
    return false;
  }
}

export const imageUrlSchema = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    const trimmed = typeof val === "string" ? val.trim() : "";
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine((val) => val === null || utf8ByteLength(val) <= IMAGE_URL_MAX_BYTES, {
    message: "La imagen excede 8 KB; usa una URL https:// o ruta local /...",
  })
  .refine((val) => val === null || isValidCatalogImageUrl(val), {
    message: "Usa una URL https:// válida o una ruta local que comience con /",
  });

export const satClaveProdServSchema = z
  .string().trim().regex(/^\d{8}$/, "La clave ProdServ SAT debe tener 8 dígitos");

export const satClaveUnidadSchema = z
  .string().trim().toUpperCase().regex(/^[A-Z0-9]{2,3}$/, "La clave de unidad SAT debe tener 2 o 3 caracteres");

const optionalTrimmed = (max: number) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((val) => {
      const trimmed = typeof val === "string" ? val.trim() : "";
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((val) => val === null || val.length <= max, { message: `No debe exceder ${max} caracteres` });

const centsInt = z.number().int().min(0, "El monto no puede ser negativo").max(100_000_000);

export const menuItemVariantInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1, "El nombre de la variante es obligatorio").max(80),
  sku: optionalTrimmed(48),
  barcode: optionalTrimmed(48),
  priceCents: centsInt,
  isActive: z.boolean().default(true),
});

export const comboItemInputSchema = z.object({
  itemId: z.string().trim().min(1, "Selecciona un platillo para el espacio del combo"),
  extraPriceCents: centsInt.default(0),
});

export const comboGroupInputSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1, "El nombre del grupo de combo es obligatorio").max(80),
    basePriceCents: centsInt.default(0),
    qtyFree: z.number().int().min(0).max(20).default(1),
    qtyMax: z.number().int().min(1).max(20).default(1),
    isUpsell: z.boolean().default(false),
    sequence: z.number().int().min(0).max(9999).default(10),
    items: z.array(comboItemInputSchema).min(1, "Cada grupo del combo debe tener al menos un platillo"),
  })
  .superRefine((group, ctx) => {
    if (group.qtyMax < group.qtyFree) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["qtyMax"], message: "La cantidad máxima debe ser >= incluidas" });
    }
    const seen = new Set<string>();
    for (const item of group.items) {
      if (seen.has(item.itemId)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["items"], message: "No repitas el mismo platillo en el grupo" });
        break;
      }
      seen.add(item.itemId);
    }
  });

/** Kitchen of the current branch: null removes the assignment, missing leaves it as it is. */
const kitchenStationIdSchema = z.string().trim().min(1).max(64).nullable().optional();

export const upsertMenuItemSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120),
    description: optionalTrimmed(500),
    categoryId: optionalTrimmed(64),
    sku: optionalTrimmed(48),
    barcode: optionalTrimmed(48),
    imageUrl: imageUrlSchema,
    itemType: MenuItemTypeInputSchema.default("CONSUMABLE"),
    basePriceCents: centsInt,
    costCents: centsInt.default(0),
    prepTimeMinutes: z.number().int().min(0).max(240).default(8),
    hasMedicalAllergyWarning: z.boolean().default(false),
    allergenTags: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
    availableInPos: z.boolean().default(true),
    availableInSelfOrder: z.boolean().default(true),
    isFavorite: z.boolean().default(false),
    isActive: z.boolean().default(true),
    sequence: z.number().int().min(0).max(9999).default(10),
    satClaveProdServ: satClaveProdServSchema.default("90101501"),
    satClaveUnidad: satClaveUnidadSchema.default("E48"),
    taxIds: z.array(z.string().trim().min(1)).default([]),
    modifierGroupIds: z.array(z.string().trim().min(1)).default([]),
    variants: z.array(menuItemVariantInputSchema).default([]),
    comboGroups: z.array(comboGroupInputSchema).default([]),
    kitchenStationId: kitchenStationIdSchema,
  })
  .superRefine((item, ctx) => {
    const variantNames = new Set<string>();
    for (const v of item.variants) {
      const normalized = v.name.toLowerCase();
      if (variantNames.has(normalized)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["variants"], message: `La variante "${v.name}" está duplicada` });
        break;
      }
      variantNames.add(normalized);
    }
    if (item.itemType === "COMBO" && item.comboGroups.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["comboGroups"], message: "Un combo requiere al menos un grupo de selección" });
    }
    const groupNames = new Set<string>();
    for (const grp of item.comboGroups) {
      const normalized = grp.name.toLowerCase();
      if (groupNames.has(normalized)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["comboGroups"], message: `El grupo "${grp.name}" está duplicado` });
        break;
      }
      groupNames.add(normalized);
      if (item.id && grp.items.some((ci) => ci.itemId === item.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["comboGroups"], message: "Un combo no puede incluirse a sí mismo" });
      }
    }
  });

export const toggleMenuItemActiveSchema = z.object({
  menuItemId: z.string().trim().min(1, "Platillo requerido"),
  isActive: z.boolean(),
});

export const snoozeItemSchema = z.object({
  menuItemId: z.string().trim().min(1, "Platillo requerido"),
  duration: SnoozeDurationSchema.default("end_of_day"),
  reason: optionalTrimmed(160),
});

export const unsnoozeItemSchema = z.object({
  menuItemId: z.string().trim().min(1, "Platillo requerido"),
});

export const upsertCategorySchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80),
    description: optionalTrimmed(240),
    parentId: optionalTrimmed(64),
    sequence: z.number().int().min(0).max(9999).default(10),
    colorToken: optionalTrimmed(24),
    availableFromHour: z.number().min(0).max(23.5).default(0),
    availableUntilHour: z.number().min(0.5).max(24).default(24),
    defaultCourseTemplateId: optionalTrimmed(64),
    isActive: z.boolean().default(true),
    kitchenStationId: kitchenStationIdSchema,
  })
  .superRefine((cat, ctx) => {
    if (cat.availableUntilHour <= cat.availableFromHour) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["availableUntilHour"], message: "La hora de fin debe ser mayor a la de inicio" });
    }
    if (cat.id && cat.parentId && cat.id === cat.parentId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["parentId"], message: "Una categoría no puede ser su propia categoría padre" });
    }
  });

export const deleteCategorySchema = z.object({
  categoryId: z.string().trim().min(1, "Categoría requerida"),
});

export const upsertCourseTemplateSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2, "El nombre del tiempo debe tener al menos 2 caracteres").max(60),
  sequence: z.number().int().min(0).max(9999).default(10),
});

export const modifierOptionInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  clientKey: z.string().trim().min(1),
  name: z.string().trim().min(1, "El nombre de la opción es obligatorio").max(80),
  priceExtraCents: centsInt.default(0),
  excludedKeys: z.array(z.string().trim().min(1)).default([]),
  sequence: z.number().int().min(0).max(9999).default(10),
  isActive: z.boolean().default(true),
});

export const upsertModifierGroupSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80),
    selectionType: ModifierSelectionTypeInputSchema.default("SINGLE"),
    minSelect: z.number().int().min(0).max(20).default(0),
    maxSelect: z.number().int().min(1).max(20).default(1),
    isRequired: z.boolean().default(false),
    sequence: z.number().int().min(0).max(9999).default(10),
    options: z.array(modifierOptionInputSchema).min(1, "Agrega al menos una opción al grupo"),
  })
  .superRefine((group, ctx) => {
    if (group.maxSelect < group.minSelect) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["maxSelect"], message: "El máximo debe ser mayor o igual al mínimo" });
    }
    if (group.selectionType === "SINGLE" && group.maxSelect !== 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["maxSelect"], message: "En selección única el máximo debe ser 1" });
    }
    if (group.isRequired && group.minSelect < 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["minSelect"], message: "Un grupo obligatorio requiere mínimo 1 selección" });
    }
    const keys = new Set(group.options.map((o) => o.clientKey));
    const names = new Set<string>();
    for (const opt of group.options) {
      const normalized = opt.name.toLowerCase();
      if (names.has(normalized)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["options"], message: `La opción "${opt.name}" está duplicada` });
        break;
      }
      names.add(normalized);
      if (opt.excludedKeys.some((k) => k === opt.clientKey || !keys.has(k))) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["options"], message: `Exclusiones inválidas en "${opt.name}"` });
        break;
      }
    }
  });

export const deleteModifierGroupSchema = z.object({
  modifierGroupId: z.string().trim().min(1, "Grupo requerido"),
});

export const upsertTaxSchema = z.object({
  id: z.string().trim().min(1).optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,32}$/, "Usa mayúsculas, números y _ (ej. IVA_16)"),
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80),
  receiptLabel: z.string().trim().min(1, "Etiqueta en ticket requerida").max(32),
  taxCategory: TaxCategoryInputSchema,
  rateBps: z.number().int().min(0).max(100_000),
  priceInclude: z.boolean().default(true),
  includeBaseAmount: z.boolean().default(false),
  isBaseAffected: z.boolean().default(true),
  sequence: z.number().int().min(0).max(9999).default(20),
  satTaxCode: z.string().trim().regex(/^\d{3}$/, "Código fiscal SAT de 3 dígitos (ej. 002)").default("002"),
  satFactorType: SatFactorTypeSchema.default("TASA"),
  isActive: z.boolean().default(true),
});

export const toggleTaxActiveSchema = z.object({
  taxId: z.string().trim().min(1, "Impuesto requerido"),
  isActive: z.boolean(),
});

export const pricelistRuleInputSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    scope: PricelistScopeInputSchema.default("ALL"),
    targetId: optionalTrimmed(64),
    minQty: z.number().min(1, "Cantidad mínima >= 1").max(9999).default(1),
    startsAt: optionalTrimmed(40),
    endsAt: optionalTrimmed(40),
    computeType: PricelistComputeTypeInputSchema.default("PERCENT_DISCOUNT"),
    fixedPriceCents: centsInt.nullable().default(null),
    discountBps: z.number().int().min(0).max(10_000).nullable().default(null),
    isActive: z.boolean().default(true),
  })
  .superRefine((rule, ctx) => {
    if (rule.scope !== "ALL" && !rule.targetId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetId"], message: "Selecciona el objetivo de la regla" });
    }
    if (rule.computeType === "FIXED" && rule.fixedPriceCents === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fixedPriceCents"], message: "Indica el precio fijo en MXN" });
    }
    if (rule.computeType === "PERCENT_DISCOUNT" && rule.discountBps === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["discountBps"], message: "Indica el porcentaje de descuento" });
    }
    if (rule.startsAt && rule.endsAt) {
      const start = new Date(rule.startsAt);
      const end = new Date(rule.endsAt);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endsAt"], message: "La fecha de fin debe ser posterior a la de inicio" });
      }
    }
  });

export const upsertPricelistSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80),
  locationId: optionalTrimmed(64),
  isActive: z.boolean().default(true),
  rules: z.array(pricelistRuleInputSchema).min(1, "Agrega al menos una regla de precio"),
});

export const togglePricelistActiveSchema = z.object({
  pricelistId: z.string().trim().min(1, "Lista requerida"),
  isActive: z.boolean(),
});

export type UpsertMenuItemInput = z.infer<typeof upsertMenuItemSchema>;
export type ToggleMenuItemActiveInput = z.infer<typeof toggleMenuItemActiveSchema>;
export type SnoozeItemInput = z.infer<typeof snoozeItemSchema>;
export type UnsnoozeItemInput = z.infer<typeof unsnoozeItemSchema>;
export type UpsertCategoryInput = z.infer<typeof upsertCategorySchema>;
export type DeleteCategoryInput = z.infer<typeof deleteCategorySchema>;
export type UpsertCourseTemplateInput = z.infer<typeof upsertCourseTemplateSchema>;
export type UpsertModifierGroupInput = z.infer<typeof upsertModifierGroupSchema>;
export type DeleteModifierGroupInput = z.infer<typeof deleteModifierGroupSchema>;
export type UpsertTaxInput = z.infer<typeof upsertTaxSchema>;
export type ToggleTaxActiveInput = z.infer<typeof toggleTaxActiveSchema>;
export type UpsertPricelistInput = z.infer<typeof upsertPricelistSchema>;
export type TogglePricelistActiveInput = z.infer<typeof togglePricelistActiveSchema>;
