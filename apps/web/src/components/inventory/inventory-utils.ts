import type {
  PrepBatchOrderState,
  RecipeMode,
  StockCountState,
  StockMoveKind,
  UomDimension,
} from "@dolphin/db";
import {
  computeAvcoLineCost,
  computeDishFoodCost,
  convertQuantity,
  explodeRecipe,
  formatCentsToMxn,
  getAvcoUnitCostExactCents,
  toDecimal,
  type DishFoodCostResult,
  type InventoryItemCostSpec,
  type RecipeSpec,
  type UomDefinition,
} from "@dolphin/domain";
import { getPricingUnit } from "@/lib/quantities";
import { toDomainItemSpec, toDomainUom } from "@/schemas/inventory";
import type {
  InventoryItemDto,
  RecipeDto,
  StockMoveDto,
  UomDto,
} from "./types";

export const MOVE_KIND_LABELS: Record<StockMoveKind, string> = {
  RECEIPT: "Compra",
  POS_BACKFLUSH: "Venta",
  POS_RETURN: "Devolución",
  PREP_CONSUME: "Usado en una preparación",
  PREP_PRODUCE: "Preparación hecha",
  COUNT_ADJUST: "Conteo",
  WASTE: "Merma",
  TRANSFER: "Traspaso",
};

export const COUNT_STATE_LABELS: Record<StockCountState, string> = {
  DRAFT: "Sin terminar",
  COUNTING: "Sin terminar",
  REVIEW: "Por revisar",
  POSTED: "Terminado",
  CANCELLED: "Cancelado",
};

export const COUNT_STATE_VARIANTS: Record<
  StockCountState,
  "available" | "warning" | "danger" | "occupied"
> = {
  DRAFT: "occupied",
  COUNTING: "occupied",
  REVIEW: "warning",
  POSTED: "available",
  CANCELLED: "danger",
};

export function isOpenCount(state: StockCountState): boolean {
  return state === "DRAFT" || state === "COUNTING" || state === "REVIEW";
}

export function isOpenBatch(state: PrepBatchOrderState): boolean {
  return state === "DRAFT" || state === "CONFIRMED" || state === "IN_PROGRESS";
}

export const UOM_DIMENSION_LABELS: Record<UomDimension, string> = {
  WEIGHT: "Peso",
  VOLUME: "Volumen",
  UNIT: "Pieza / Unidad",
};

export function formatQty(value: string | number, maxDecimals = 2): string {
  const d = toDecimal(value);
  if (!d.isFinite()) return "0";
  const rounded = d.toDecimalPlaces(maxDecimals);
  return rounded
    .toFixed(rounded.isInteger() ? 0 : Math.min(maxDecimals, 4))
    .replace(/(\.\d*?[1-9])0+$/, "$1")
    .replace(/\.0+$/, "");
}

/** Average cost of one unit, or of several when the price is said by the kilo. */
export function formatAvcoUnitCost(
  avgUnitCostCents: number,
  avgCostSubCents: number,
  units = 1,
): string {
  const exactCents = getAvcoUnitCostExactCents(
    Math.max(0, avgUnitCostCents),
    avgCostSubCents,
  ).mul(units);
  const pesos = exactCents.div(100);
  if (pesos.gt(0) && pesos.lt(1)) {
    return `$${pesos.toFixed(4).replace(/(\.\d{2,}?)0+$/, "$1")}`;
  }
  return formatCentsToMxn(Math.round(exactCents.toNumber()));
}

export function isInboundMove(move: StockMoveDto): boolean {
  return move.destZoneUsage === "INTERNAL" && move.srcZoneUsage !== "INTERNAL";
}

/** Counting speaks in kilos and litres, like the scale does. */
export function getSpokenUomId(item: InventoryItemDto, uoms: readonly UomDto[]): string {
  const { unit } = getPricingUnit(item.stockUomSymbol);
  return uoms.find((uom) => uom.symbol === unit)?.id ?? item.stockUomId;
}

/** Recipes speak in grams and millilitres even when the storeroom counts kilos and litres. */
export function getRecipeUomId(item: InventoryItemDto, uoms: readonly UomDto[]): string {
  const small = { kg: "g", L: "ml" }[item.stockUomSymbol];
  return uoms.find((uom) => uom.symbol === small)?.id ?? item.stockUomId;
}

export function getCompatibleUomsForItem(
  item: InventoryItemDto | undefined,
  allUoms: readonly UomDto[],
): UomDto[] {
  if (!item) return [...allUoms];
  const stockUom = allUoms.find((u) => u.id === item.stockUomId);
  if (!stockUom) return [...allUoms];
  const aliasDims = new Set(item.aliases.map((a) => a.uomDimension));
  const aliasIds = new Set(item.aliases.map((a) => a.uomId));
  return allUoms.filter(
    (u) =>
      u.dimension === stockUom.dimension ||
      aliasDims.has(u.dimension) ||
      aliasIds.has(u.id),
  );
}

export function buildClientDomainMaps(
  items: readonly InventoryItemDto[],
  recipes: readonly RecipeDto[],
  uoms: readonly UomDto[],
): {
  uomMap: Map<string, UomDefinition>;
  itemsById: Record<string, InventoryItemCostSpec>;
  recipesByItemId: Record<string, RecipeSpec>;
} {
  const uomMap = new Map<string, UomDefinition>();
  for (const u of uoms) uomMap.set(u.id, toDomainUom(u));

  const itemsById: Record<string, InventoryItemCostSpec> = {};
  for (const item of items) {
    const stockUomRow = uoms.find((u) => u.id === item.stockUomId);
    if (!stockUomRow) continue;
    itemsById[item.id] = toDomainItemSpec({
      id: item.id,
      name: item.name,
      trackInventory: item.trackInventory,
      stockUom: stockUomRow,
      aliases: item.aliases
        .map((a) => {
          const aliasUom = uoms.find((u) => u.id === a.uomId);
          return aliasUom
            ? { id: a.id, uom: aliasUom, customToStock: a.customToStock }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
      avgUnitCostCents: item.avgUnitCostCents,
      avgCostSubCents: item.avgCostSubCents,
    });
  }

  const itemPrepMap = new Map(items.map((it) => [it.id, it.isPrepBatch]));
  const recipesByItemId: Record<string, RecipeSpec> = {};
  for (const recipe of recipes) {
    if (!recipe.isActive) continue;
    const outputUom = uomMap.get(recipe.outputUomId);
    if (!outputUom) continue;
    const lines = recipe.lines
      .map((line) => {
        const lineUom = uomMap.get(line.uomId);
        if (!lineUom) return null;
        return {
          id: line.id,
          itemId: line.componentItemId,
          netQty: line.netQty,
          yieldPct: line.yieldPct,
          uom: lineUom,
          includeInBackflush: true,
          includeInCosting: true,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (recipe.outputInventoryItemId) {
      recipesByItemId[recipe.outputInventoryItemId] = {
        id: recipe.id,
        itemId: recipe.outputInventoryItemId,
        yieldQty: recipe.outputQty,
        yieldUom: outputUom,
        batchYieldPct: recipe.batchYieldPct,
        isStockedPrep: itemPrepMap.get(recipe.outputInventoryItemId) ?? false,
        lines,
      };
    }
    if (recipe.menuItemId && recipe.mode === "BACKFLUSH_ON_SALE") {
      const key = `menu:${recipe.menuItemId}`;
      recipesByItemId[key] = {
        id: recipe.id,
        itemId: key,
        yieldQty: recipe.outputQty,
        yieldUom: outputUom,
        batchYieldPct: recipe.batchYieldPct,
        isStockedPrep: false,
        lines,
      };
    }
  }
  return { uomMap, itemsById, recipesByItemId };
}

export function computeEstimatedWasteLoss(params: {
  item: InventoryItemDto | undefined;
  uomId: string;
  qty: string;
  uoms: readonly UomDto[];
}): { stockQty: string; cents: number; error: string | null } | null {
  const { item, uomId, qty, uoms } = params;
  if (!item || !uomId) return null;
  const moveUomRow = uoms.find((u) => u.id === uomId);
  const stockUomRow = uoms.find((u) => u.id === item.stockUomId);
  if (!moveUomRow || !stockUomRow) return null;
  const parsed = Number(qty);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { stockQty: "0", cents: 0, error: null };
  }
  try {
    const spec = toDomainItemSpec({
      id: item.id,
      name: item.name,
      trackInventory: item.trackInventory,
      stockUom: stockUomRow,
      aliases: item.aliases
        .map((a) => {
          const aliasUom = uoms.find((u) => u.id === a.uomId);
          return aliasUom
            ? { id: a.id, uom: aliasUom, customToStock: a.customToStock }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
      avgUnitCostCents: item.avgUnitCostCents,
      avgCostSubCents: item.avgCostSubCents,
    });
    const converted = convertQuantity({
      qty: parsed,
      fromUom: toDomainUom(moveUomRow),
      toUom: toDomainUom(stockUomRow),
      item: spec,
    }).toDecimalPlaces(4);
    const cents = computeAvcoLineCost(
      converted,
      item.avgUnitCostCents,
      item.avgCostSubCents,
    ).totalCostCents;
    return { stockQty: converted.toFixed(4), cents, error: null };
  } catch {
    return {
      stockQty: "0",
      cents: 0,
      error: "Unidad sin equivalencia configurada para este insumo",
    };
  }
}

export function computeLiveRecipePreview(params: {
  editingRecipeId?: string;
  mode: RecipeMode;
  menuItemId: string;
  outputInventoryItemId: string;
  outputQty: string;
  outputUomId: string;
  batchYieldPct: string;
  sellingPriceCents: number;
  lines: ReadonlyArray<{
    clientKey: string;
    componentItemId: string;
    netQty: string;
    yieldPct: string;
    uomId: string;
  }>;
  activeItems: readonly InventoryItemDto[];
  recipes: readonly RecipeDto[];
  uoms: readonly UomDto[];
}): {
  costing: DishFoodCostResult | null;
  lineCosts: Record<string, { grossQty: string; costCents: number }>;
  error: string | null;
} {
  const uomById = new Map(params.uoms.map((u) => [u.id, u]));
  const itemById = new Map(params.activeItems.map((it) => [it.id, it]));
  const outUomRow = uomById.get(params.outputUomId);
  if (!outUomRow || params.lines.length === 0) {
    return { costing: null, lineCosts: {}, error: null };
  }

  try {
    const { itemsById, recipesByItemId } = buildClientDomainMaps(
      params.activeItems,
      params.recipes,
      params.uoms,
    );
    const rootKey =
      params.mode === "BATCH_PREP" && params.outputInventoryItemId
        ? params.outputInventoryItemId
        : `draft:${params.menuItemId || "dish"}`;

    recipesByItemId[rootKey] = {
      id: params.editingRecipeId,
      itemId: rootKey,
      yieldQty: params.outputQty || "1",
      yieldUom: toDomainUom(outUomRow),
      batchYieldPct: params.batchYieldPct || "100",
      isStockedPrep: params.mode === "BATCH_PREP",
      lines: params.lines.map((line) => {
        const lineUom = uomById.get(line.uomId);
        if (!lineUom) throw new Error("Unidad de línea faltante");
        return {
          id: line.clientKey,
          itemId: line.componentItemId,
          netQty: line.netQty || "0",
          yieldPct: line.yieldPct || "100",
          uom: toDomainUom(lineUom),
          includeInBackflush: true,
          includeInCosting: true,
        };
      }),
    };

    const explosion = explodeRecipe({
      rootItemId: rootKey,
      qty: 1,
      requestedUom: toDomainUom(outUomRow),
      mode: "COSTING_ROLLUP",
      recipesByItemId,
      itemsById,
    });
    const costing = computeDishFoodCost({
      sellingPriceCents: params.sellingPriceCents,
      explosion,
    });

    const lineCosts: Record<string, { grossQty: string; costCents: number }> = {};
    for (const line of params.lines) {
      const comp = itemById.get(line.componentItemId);
      const lineUom = uomById.get(line.uomId);
      const compSpec = itemsById[line.componentItemId];
      if (!comp || !lineUom || !compSpec) continue;
      const net = toDecimal(line.netQty || "0");
      const yPct = toDecimal(line.yieldPct || "100");
      if (net.lte(0) || yPct.lte(0)) continue;

      const grossInput = net.mul(100).div(yPct);
      const grossInStock = convertQuantity({
        qty: grossInput,
        fromUom: toDomainUom(lineUom),
        toUom: compSpec.stockUom,
        item: compSpec,
      });
      const costCents = computeAvcoLineCost(
        grossInStock,
        comp.avgUnitCostCents,
        comp.avgCostSubCents,
      ).totalCostCents;
      lineCosts[line.clientKey] = {
        grossQty: `${formatQty(grossInput.toFixed(4), 2)} ${lineUom.symbol}`,
        costCents,
      };
    }
    return { costing, lineCosts, error: null };
  } catch (err) {
    return {
      costing: null,
      lineCosts: {},
      error: err instanceof Error ? err.message : "Error de cálculo",
    };
  }
}
