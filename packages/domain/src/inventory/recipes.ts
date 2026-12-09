import Decimal from "decimal.js";
import { Cents, assertNonNegativeCents, normalizeZero } from "../money/index";
import { computeAvcoLineCost } from "./avco";
import { ItemUomAlias, UomDefinition, getUomConversionRatio } from "./uom";

export type RecipeExplosionMode = "POS_BACKFLUSH" | "COSTING_ROLLUP";

export class CircularRecipeError extends Error {
  public readonly cycle: readonly string[];

  constructor(cycle: readonly string[]) {
    super(`Receta circular detectada: ${cycle.join(" -> ")}`);
    this.name = "CircularRecipeError";
    this.cycle = cycle;
    Object.setPrototypeOf(this, CircularRecipeError.prototype);
  }
}

export class RecipeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecipeValidationError";
    Object.setPrototypeOf(this, RecipeValidationError.prototype);
  }
}

export interface InventoryItemCostSpec {
  id: string;
  name?: string;
  stockUom: UomDefinition;
  aliases?: readonly ItemUomAlias[];
  avgUnitCostCents?: Cents;
  avgCostSubCents?: number;
  /** Whether POS backflush deducts stock for this item (default true). */
  isStockTracked?: boolean;
}

export interface RecipeIngredientLineSpec {
  id?: string;
  itemId: string;
  netQty: Decimal.Value;
  uom: UomDefinition;
  /** Trim/peel yield % (default 100): `gross = net / (yieldPct / 100)`. */
  yieldPct?: Decimal.Value;
  includeInBackflush?: boolean;
  includeInCosting?: boolean;
}

export interface RecipeSpec {
  id?: string;
  itemId: string;
  yieldQty: Decimal.Value;
  yieldUom: UomDefinition;
  /** Batch cooking yield % (default 100), e.g. 85 means 15% reduction loss. */
  batchYieldPct?: Decimal.Value;
  /**
   * When true, sub-recipe is prepped and stocked in inventory:
   * - `POS_BACKFLUSH` stops here and deducts the stocked sub-recipe item.
   * - `COSTING_ROLLUP` recurses through to raw leaf ingredients.
   */
  isStockedPrep?: boolean;
  lines: readonly RecipeIngredientLineSpec[];
}

export interface ExplodeRecipeInput {
  rootItemId: string;
  qty?: Decimal.Value;
  requestedUom?: UomDefinition;
  mode: RecipeExplosionMode;
  recipesByItemId: ReadonlyMap<string, RecipeSpec> | Readonly<Record<string, RecipeSpec>>;
  itemsById: ReadonlyMap<string, InventoryItemCostSpec> | Readonly<Record<string, InventoryItemCostSpec>>;
}

export interface ExplodedIngredientLine {
  itemId: string;
  name?: string;
  stockUom: UomDefinition;
  netQty: Decimal;
  grossQty: Decimal;
  wasteQty: Decimal;
  exactCostCents: Decimal;
  costCents: Cents;
  sourceLineCount: number;
}

export interface ExplodedRecipeResult {
  rootItemId: string;
  mode: RecipeExplosionMode;
  requestedQty: Decimal;
  ingredients: ExplodedIngredientLine[];
  exactTotalCostCents: Decimal;
  totalCostCents: Cents;
}

export type ComputeDishFoodCostInput =
  | { sellingPriceCents: Cents; totalCostCents: Cents; exactTotalCostCents?: Decimal.Value }
  | { sellingPriceCents: Cents; explosion: ExplodedRecipeResult }
  | { sellingPriceCents: Cents; recipe: ExplodeRecipeInput };

export interface DishFoodCostResult {
  sellingPriceCents: Cents;
  totalCostCents: Cents;
  exactTotalCostCents: Decimal;
  grossMarginCents: Cents;
  /** Percentage on 0–100 scale (`Decimal`), rounded to 2 decimal places. */
  foodCostPct: Decimal;
  /** Percentage on 0–100 scale (`Decimal`), rounded to 2 decimal places. */
  grossMarginPct: Decimal;
  foodCostBps: number;
  grossMarginBps: number;
}

interface LeafAccumulator {
  item: InventoryItemCostSpec;
  netQty: Decimal;
  grossQty: Decimal;
  sourceLineCount: number;
}

interface RationalQty {
  num: Decimal;
  den: Decimal;
}

function lookupRecord<T>(
  source: ReadonlyMap<string, T> | Readonly<Record<string, T>>,
  key: string
): T | undefined {
  if (source instanceof Map) return source.get(key);
  const record = source as Readonly<Record<string, T>>;
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

function parsePositiveDecimal(value: Decimal.Value, label: string): Decimal {
  let d: Decimal;
  try {
    d = new Decimal(value);
  } catch {
    throw new RecipeValidationError(`Valor inválido para ${label}`);
  }
  if (!d.isFinite() || d.lte(0)) {
    throw new RecipeValidationError(`${label} debe ser finito y mayor a 0`);
  }
  return d;
}

function parseNonNegativeDecimal(value: Decimal.Value, label: string): Decimal {
  let d: Decimal;
  try {
    d = new Decimal(value);
  } catch {
    throw new RecipeValidationError(`Valor inválido para ${label}`);
  }
  if (!d.isFinite() || d.lt(0)) {
    throw new RecipeValidationError(`${label} no puede ser negativo ni infinito`);
  }
  return d.isZero() ? new Decimal(0) : d;
}

function accumulateLeaf(
  leaves: Map<string, LeafAccumulator>,
  item: InventoryItemCostSpec,
  netQty: RationalQty,
  grossQty: RationalQty,
  sourceUom: UomDefinition
): void {
  const ratio = getUomConversionRatio(sourceUom, item.stockUom, item);
  const netInStock = netQty.num.mul(ratio.num).div(netQty.den.mul(ratio.den));
  const grossInStock = grossQty.num.mul(ratio.num).div(grossQty.den.mul(ratio.den));
  const existing = leaves.get(item.id);
  if (existing) {
    existing.netQty = existing.netQty.plus(netInStock);
    existing.grossQty = existing.grossQty.plus(grossInStock);
    existing.sourceLineCount += 1;
    return;
  }
  leaves.set(item.id, { item, netQty: netInStock, grossQty: grossInStock, sourceLineCount: 1 });
}

/**
 * Recursively explodes a recipe into merged leaf ingredients in each item's
 * `stockUom`, applying trim/peel `yieldPct`, batch cooking `batchYieldPct`,
 * cycle detection (`CircularRecipeError`), and `POS_BACKFLUSH` vs
 * `COSTING_ROLLUP` rules while keeping rational fractions exact until leaf division.
 */
export function explodeRecipe(input: ExplodeRecipeInput): ExplodedRecipeResult {
  const requestedQty = parseNonNegativeDecimal(input.qty ?? 1, "qty");
  const rootRecipe = lookupRecord(input.recipesByItemId, input.rootItemId);
  const rootItem = lookupRecord(input.itemsById, input.rootItemId);

  if (!rootRecipe && !rootItem) {
    throw new RecipeValidationError(`No existe receta ni insumo para "${input.rootItemId}"`);
  }
  if (requestedQty.isZero()) {
    return {
      rootItemId: input.rootItemId,
      mode: input.mode,
      requestedQty: new Decimal(0),
      ingredients: [],
      exactTotalCostCents: new Decimal(0),
      totalCostCents: 0,
    };
  }

  const leaves = new Map<string, LeafAccumulator>();

  const visit = (
    itemId: string,
    neededNet: RationalQty,
    neededGross: RationalQty,
    neededUom: UomDefinition,
    visitingPath: string[],
    depth: number
  ): void => {
    const recipe = lookupRecord(input.recipesByItemId, itemId);
    const item = lookupRecord(input.itemsById, itemId);
    const stopAtStockedPrep =
      depth > 0 && input.mode === "POS_BACKFLUSH" && Boolean(recipe?.isStockedPrep);

    if (!recipe || stopAtStockedPrep) {
      if (!item) {
        throw new RecipeValidationError(`Insumo "${itemId}" no encontrado en itemsById`);
      }
      if (input.mode === "POS_BACKFLUSH" && item.isStockTracked === false) return;
      accumulateLeaf(leaves, item, neededNet, neededGross, neededUom);
      return;
    }

    const cycleIdx = visitingPath.indexOf(itemId);
    if (cycleIdx !== -1) {
      throw new CircularRecipeError([...visitingPath.slice(cycleIdx), itemId]);
    }

    const yieldQty = parsePositiveDecimal(recipe.yieldQty, `Recipe(${itemId}).yieldQty`);
    const batchYieldPct = parsePositiveDecimal(
      recipe.batchYieldPct ?? 100,
      `Recipe(${itemId}).batchYieldPct`
    );
    const yieldRatio = getUomConversionRatio(neededUom, recipe.yieldUom, item);
    // batches = (neededGross * yieldRatio) / (yieldQty * batchYieldPct / 100)
    const batchNum = neededGross.num.mul(yieldRatio.num).mul(100);
    const batchDen = neededGross.den.mul(yieldRatio.den).mul(yieldQty).mul(batchYieldPct);

    visitingPath.push(itemId);
    for (const line of recipe.lines) {
      if (input.mode === "POS_BACKFLUSH" && line.includeInBackflush === false) continue;
      if (input.mode === "COSTING_ROLLUP" && line.includeInCosting === false) continue;

      const baseNet = parseNonNegativeDecimal(
        line.netQty,
        `Recipe(${itemId}).line(${line.itemId}).netQty`
      );
      if (baseNet.isZero()) continue;

      const yieldPct = parsePositiveDecimal(
        line.yieldPct ?? 100,
        `Recipe(${itemId}).line(${line.itemId}).yieldPct`
      );
      const lineNet: RationalQty = { num: batchNum.mul(baseNet), den: batchDen };
      const lineGross: RationalQty = { num: lineNet.num.mul(100), den: lineNet.den.mul(yieldPct) };
      visit(line.itemId, lineNet, lineGross, line.uom, visitingPath, depth + 1);
    }
    visitingPath.pop();
  };

  const startUom = input.requestedUom ?? rootRecipe?.yieldUom ?? rootItem!.stockUom;
  const rootQty: RationalQty = { num: requestedQty, den: new Decimal(1) };
  visit(input.rootItemId, rootQty, rootQty, startUom, [], 0);

  let exactTotalCostCents = new Decimal(0);
  const ingredients: ExplodedIngredientLine[] = [];

  for (const acc of leaves.values()) {
    const cost = computeAvcoLineCost(
      acc.grossQty,
      acc.item.avgUnitCostCents ?? 0,
      acc.item.avgCostSubCents ?? 0
    );
    exactTotalCostCents = exactTotalCostCents.plus(cost.exactCostCents);
    const wasteQty = acc.grossQty.minus(acc.netQty);

    ingredients.push({
      itemId: acc.item.id,
      name: acc.item.name,
      stockUom: acc.item.stockUom,
      netQty: acc.netQty,
      grossQty: acc.grossQty,
      wasteQty: wasteQty.isZero() ? new Decimal(0) : wasteQty,
      exactCostCents: cost.exactCostCents,
      costCents: cost.totalCostCents,
      sourceLineCount: acc.sourceLineCount,
    });
  }

  return {
    rootItemId: input.rootItemId,
    mode: input.mode,
    requestedQty,
    ingredients,
    exactTotalCostCents: exactTotalCostCents.isZero() ? new Decimal(0) : exactTotalCostCents,
    totalCostCents: normalizeZero(
      exactTotalCostCents.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
    ),
  };
}

/**
 * Computes dish food cost %, gross margin in integer cents, and gross margin %
 * against pre-tax `sellingPriceCents`.
 */
export function computeDishFoodCost(input: ComputeDishFoodCostInput): DishFoodCostResult {
  const sellingPriceCents = assertNonNegativeCents(input.sellingPriceCents, "sellingPriceCents");
  let exactTotalCostCents: Decimal;
  let totalCostCents: Cents;

  if ("recipe" in input) {
    const explosion = explodeRecipe({ ...input.recipe, mode: "COSTING_ROLLUP" });
    exactTotalCostCents = explosion.exactTotalCostCents;
    totalCostCents = explosion.totalCostCents;
  } else if ("explosion" in input) {
    exactTotalCostCents = input.explosion.exactTotalCostCents;
    totalCostCents = assertNonNegativeCents(input.explosion.totalCostCents, "explosion.totalCostCents");
  } else {
    totalCostCents = assertNonNegativeCents(input.totalCostCents, "totalCostCents");
    exactTotalCostCents = parseNonNegativeDecimal(
      input.exactTotalCostCents ?? totalCostCents,
      "exactTotalCostCents"
    );
  }

  const grossMarginCents = normalizeZero(sellingPriceCents - totalCostCents);
  if (sellingPriceCents === 0) {
    return {
      sellingPriceCents,
      totalCostCents,
      exactTotalCostCents,
      grossMarginCents,
      foodCostPct: new Decimal(0),
      grossMarginPct: new Decimal(0),
      foodCostBps: 0,
      grossMarginBps: 0,
    };
  }

  const foodCostPct = new Decimal(totalCostCents)
    .mul(100)
    .div(sellingPriceCents)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const grossMarginPct = new Decimal(grossMarginCents)
    .mul(100)
    .div(sellingPriceCents)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const foodCostBps = normalizeZero(
    new Decimal(totalCostCents).mul(10_000).div(sellingPriceCents).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
  );
  const grossMarginBps = normalizeZero(10_000 - foodCostBps);

  return {
    sellingPriceCents,
    totalCostCents,
    exactTotalCostCents,
    grossMarginCents,
    foodCostPct: foodCostPct.isZero() ? new Decimal(0) : foodCostPct,
    grossMarginPct: grossMarginPct.isZero() ? new Decimal(0) : grossMarginPct,
    foodCostBps,
    grossMarginBps,
  };
}
