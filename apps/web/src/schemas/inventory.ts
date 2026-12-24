import {
  computeAvcoLineCost,
  toDecimal,
  type InventoryItemCostSpec,
  type ItemUomAlias as DomainItemUomAlias,
  type UomDefinition,
} from "@dolphin/domain";
import { z } from "zod";

export const RECIPE_MODES = ["BACKFLUSH_ON_SALE", "BATCH_PREP"] as const;
export const UOM_DIMENSIONS = ["UNIT", "WEIGHT", "VOLUME"] as const;

export type RecipeModeInput = (typeof RECIPE_MODES)[number];
export type UomDimensionInput = (typeof UOM_DIMENSIONS)[number];

const QTY_REGEX = /^-?\d+(?:\.\d{1,4})?$/;
const FACTOR_REGEX = /^\d+(?:\.\d{1,8})?$/;

const optionalTrimmed = (max: number) =>
  z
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

/** Parses a strictly positive quantity string/number normalized to 4 decimal places. */
export function parsePositiveQty(raw: string | number): string | null {
  const str =
    typeof raw === "number"
      ? Number.isFinite(raw)
        ? raw.toString()
        : ""
      : raw.trim().replace(/,/g, "");
  if (!str || !QTY_REGEX.test(str) || str.startsWith("-")) return null;
  try {
    const d = toDecimal(str);
    if (!d.isFinite() || d.lte(0) || d.gt(1_000_000_000)) return null;
    return d.toFixed(4);
  } catch {
    return null;
  }
}

/** Parses a non-negative quantity string/number normalized to 4 decimal places. */
export function parseNonNegativeQty(raw: string | number): string | null {
  const str =
    typeof raw === "number"
      ? Number.isFinite(raw)
        ? raw.toString()
        : ""
      : raw.trim().replace(/,/g, "");
  if (!str || !QTY_REGEX.test(str) || str.startsWith("-")) return null;
  try {
    const d = toDecimal(str);
    if (!d.isFinite() || d.lt(0) || d.gt(1_000_000_000)) return null;
    return d.toFixed(4);
  } catch {
    return null;
  }
}

/** Parses a strictly positive factor string/number normalized to 8 decimal places. */
export function parsePositiveFactor(raw: string | number): string | null {
  const str =
    typeof raw === "number"
      ? Number.isFinite(raw)
        ? raw.toString()
        : ""
      : raw.trim().replace(/,/g, "");
  if (!str || !FACTOR_REGEX.test(str)) return null;
  try {
    const d = toDecimal(str);
    if (!d.isFinite() || d.lte(0) || d.gt(1_000_000_000)) return null;
    return d.toFixed(8);
  } catch {
    return null;
  }
}

const positiveQtySchema = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((val) => parsePositiveQty(val))
    .refine((val): val is string => val !== null, {
      message: `${label} debe ser un número mayor a 0 (máximo 4 decimales)`,
    });

const nonNegativeQtySchema = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((val) => parseNonNegativeQty(val))
    .refine((val): val is string => val !== null, {
      message: `${label} debe ser un número mayor o igual a 0 (máximo 4 decimales)`,
    });

const positiveFactorSchema = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((val) => parsePositiveFactor(val))
    .refine((val): val is string => val !== null, {
      message: `${label} debe ser mayor a 0 (máximo 8 decimales)`,
    });

const percentageSchema = (label: string, maxPct = 100) =>
  z
    .union([z.string(), z.number()])
    .transform((val) => parsePositiveQty(val))
    .refine((val): val is string => val !== null, {
      message: `${label} debe ser mayor a 0`,
    })
    .refine((val) => toDecimal(val).lte(maxPct), {
      message: `${label} no puede exceder ${maxPct}%`,
    });

export const itemUomAliasInputSchema = z.object({
  uomId: z.string().trim().min(1, "Selecciona la unidad de la equivalencia"),
  customToStock: positiveFactorSchema("La equivalencia en unidad base"),
  barcode: optionalTrimmed(48),
});

export const reorderRuleInputSchema = z
  .object({
    zoneId: z.string().trim().min(1, "Selecciona la zona de reorden"),
    minQty: nonNegativeQtySchema("La existencia mínima"),
    maxQty: nonNegativeQtySchema("La existencia máxima"),
    safetyDays: z.number().int().min(0).max(90).default(2),
  })
  .superRefine((rule, ctx) => {
    if (toDecimal(rule.maxQty).lt(rule.minQty)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxQty"],
        message: "El máximo debe ser mayor o igual a la existencia mínima",
      });
    }
  });

export const initialStockInputSchema = z.object({
  zoneId: z.string().trim().min(1, "Selecciona la zona inicial"),
  quantity: nonNegativeQtySchema("La existencia inicial"),
  unitCostCents: z.number().int().min(0).max(100_000_000).default(0),
});

export const upsertInventoryItemSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120),
  sku: optionalTrimmed(48),
  barcode: optionalTrimmed(48),
  categoryName: z.string().trim().min(2, "La categoría es obligatoria").max(80),
  menuItemId: optionalTrimmed(64),
  isIngredient: z.boolean().default(true),
  isPrepBatch: z.boolean().default(false),
  isPurchasable: z.boolean().default(true),
  trackInventory: z.boolean().default(true),
  stockUomId: z.string().trim().min(1, "La unidad de almacén es obligatoria"),
  purchaseUomId: z.string().trim().min(1, "La unidad de compra es obligatoria"),
  isActive: z.boolean().default(true),
  alias: itemUomAliasInputSchema.nullable().optional().default(null),
  reorderRule: reorderRuleInputSchema.nullable().optional().default(null),
  initialStock: initialStockInputSchema.nullable().optional().default(null),
});

export const recordWasteSchema = z.object({
  itemId: z.string().trim().min(1, "Selecciona un insumo"),
  zoneId: z.string().trim().min(1, "Selecciona la zona de almacén"),
  qty: positiveQtySchema("La cantidad mermada"),
  uomId: z.string().trim().min(1, "Selecciona la unidad de medida"),
  wasteReasonId: z.string().trim().min(1, "Selecciona un motivo de merma"),
  notes: optionalTrimmed(240),
});

export const openStockCountSchema = z.object({
  name: z.string().trim().min(2, "El nombre del conteo debe tener al menos 2 caracteres").max(120),
  zoneId: optionalTrimmed(64),
  blindMode: z.boolean().default(true),
});

export const stockCountLineInputSchema = z.object({
  lineId: z.string().trim().min(1, "Línea requerida"),
  countedQty: z
    .union([z.string(), z.number(), z.null()])
    .transform((val) => {
      if (val === null) return null;
      if (typeof val === "string" && val.trim().length === 0) return null;
      return parseNonNegativeQty(val);
    })
    .refine(
      (val) => val === null || parseNonNegativeQty(val) !== null,
      { message: "Cantidad contada inválida" },
    ),
  countUomId: z.string().trim().min(1, "Unidad requerida"),
});

export const saveStockCountLinesSchema = z.object({
  sessionId: z.string().trim().min(1, "Sesión de conteo requerida"),
  lines: z.array(stockCountLineInputSchema).min(1, "Captura al menos una línea"),
});

export const stockCountSessionActionSchema = z.object({
  sessionId: z.string().trim().min(1, "Sesión de conteo requerida"),
});

export const recipeLineInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  componentItemId: z.string().trim().min(1, "Selecciona un ingrediente"),
  netQty: positiveQtySchema("La cantidad neta"),
  yieldPct: percentageSchema("El rendimiento del ingrediente", 100).default("100.0000"),
  uomId: z.string().trim().min(1, "Selecciona la unidad del ingrediente"),
  isOptional: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(9999).default(10),
});

export const upsertRecipeSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    name: z.string().trim().min(2, "El nombre de la receta debe tener al menos 2 caracteres").max(120),
    mode: z.enum(RECIPE_MODES, { message: "Modo de receta inválido" }).default("BACKFLUSH_ON_SALE"),
    menuItemId: optionalTrimmed(64),
    outputInventoryItemId: optionalTrimmed(64),
    outputQty: positiveQtySchema("La cantidad producida").default("1.0000"),
    outputUomId: z.string().trim().min(1, "La unidad de salida es obligatoria"),
    batchYieldPct: percentageSchema("El rendimiento del lote", 200).default("100.0000"),
    prepMinutes: z.number().int().min(0).max(1440).default(0),
    notes: optionalTrimmed(500),
    isActive: z.boolean().default(true),
    lines: z.array(recipeLineInputSchema).min(1, "Agrega al menos un ingrediente a la receta"),
  })
  .superRefine((recipe, ctx) => {
    if (!recipe.menuItemId && !recipe.outputInventoryItemId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["menuItemId"],
        message: "Vincula un platillo de menú o una preparación de inventario",
      });
    }
    if (recipe.mode === "BATCH_PREP" && !recipe.outputInventoryItemId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["outputInventoryItemId"],
        message: "La preparación requiere un insumo de salida",
      });
    }
    if (
      recipe.outputInventoryItemId &&
      recipe.lines.some((line) => line.componentItemId === recipe.outputInventoryItemId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["lines"],
        message: "Una preparación no puede incluirse a sí misma como ingrediente",
      });
    }
  });

export const createPrepBatchOrderSchema = z.object({
  recipeId: z.string().trim().min(1, "Selecciona una preparación"),
  plannedQty: positiveQtySchema("La cantidad planeada"),
  srcZoneId: z.string().trim().min(1, "Selecciona la zona de insumos"),
  destZoneId: z.string().trim().min(1, "Selecciona la zona destino"),
});

export const completePrepBatchOrderSchema = z.object({
  batchOrderId: z.string().trim().min(1, "Orden de producción requerida"),
  producedQty: positiveQtySchema("La cantidad real producida"),
  srcZoneId: optionalTrimmed(64),
  destZoneId: optionalTrimmed(64),
});

export const cancelPrepBatchOrderSchema = z.object({
  batchOrderId: z.string().trim().min(1, "Orden de producción requerida"),
});

export interface DbUomLike {
  id: string;
  symbol: string;
  name: string;
  dimension: UomDimensionInput;
  absoluteFactor: { toString(): string } | string | number;
}

export function toDomainUom(uom: DbUomLike): UomDefinition {
  return {
    id: uom.id,
    code: uom.symbol,
    name: uom.name,
    categoryId: uom.dimension,
    absoluteFactor:
      typeof uom.absoluteFactor === "object"
        ? uom.absoluteFactor.toString()
        : uom.absoluteFactor,
    isConvertible: true,
  };
}

export function toDomainItemSpec(params: {
  id: string;
  name: string;
  trackInventory: boolean;
  stockUom: DbUomLike;
  aliases?: ReadonlyArray<{
    id?: string;
    uom: DbUomLike;
    customToStock: { toString(): string } | string | number | null;
  }>;
  avgUnitCostCents?: number;
  avgCostSubCents?: number;
}): InventoryItemCostSpec {
  const aliases: DomainItemUomAlias[] = [];
  for (const alias of params.aliases ?? []) {
    if (alias.customToStock === null) continue;
    const rawFactor =
      typeof alias.customToStock === "object"
        ? alias.customToStock.toString()
        : alias.customToStock;
    if (toDecimal(rawFactor).lte(0)) continue;
    aliases.push({
      id: alias.id,
      uom: toDomainUom(alias.uom),
      customToStock: rawFactor,
    });
  }

  return {
    id: params.id,
    name: params.name,
    stockUom: toDomainUom(params.stockUom),
    aliases,
    avgUnitCostCents: params.avgUnitCostCents ?? 0,
    avgCostSubCents: params.avgCostSubCents ?? 0,
    isStockTracked: params.trackInventory,
  };
}

export function computeLiveStockValuationCents(
  qty: string | number,
  avgUnitCostCents: number,
  avgCostSubCents = 0,
): number {
  const parsed = toDecimal(qty);
  if (!parsed.isFinite() || parsed.lte(0)) return 0;
  return computeAvcoLineCost(parsed, Math.max(0, avgUnitCostCents), avgCostSubCents)
    .totalCostCents;
}

export type UpsertInventoryItemInput = z.input<typeof upsertInventoryItemSchema>;
export type RecordWasteInput = z.input<typeof recordWasteSchema>;
export type OpenStockCountInput = z.input<typeof openStockCountSchema>;
export type SaveStockCountLinesInput = z.input<typeof saveStockCountLinesSchema>;
export type StockCountSessionActionInput = z.input<typeof stockCountSessionActionSchema>;
export type UpsertRecipeInput = z.input<typeof upsertRecipeSchema>;
export type CreatePrepBatchOrderInput = z.input<typeof createPrepBatchOrderSchema>;
export type CompletePrepBatchOrderInput = z.input<typeof completePrepBatchOrderSchema>;
export type CancelPrepBatchOrderInput = z.input<typeof cancelPrepBatchOrderSchema>;
