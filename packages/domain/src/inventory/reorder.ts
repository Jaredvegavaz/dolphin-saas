import Decimal from "decimal.js";
import { Cents, assertNonNegativeCents, normalizeZero } from "../money/index";
import { computeAvcoLineCost } from "./avco";
import { ItemUomAlias, UomDefinition, convertQuantity } from "./uom";

export type ReorderUrgency = "STOCKOUT" | "BELOW_MIN" | "LEAD_RISK";

export class ReorderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReorderValidationError";
    Object.setPrototypeOf(this, ReorderValidationError.prototype);
  }
}

export interface ReorderRuleItemInput {
  itemId: string;
  itemName?: string;
  stockUom: UomDefinition;
  aliases?: readonly ItemUomAlias[];
  onHandQty: Decimal.Value;
  incomingQty?: Decimal.Value;
  outgoingQty?: Decimal.Value;
  minQty: Decimal.Value;
  maxQty?: Decimal.Value;
  leadDays?: number;
  /** Direct average daily demand in `stockUom` (overrides lookback if provided). */
  dailyDemandQty?: Decimal.Value;
  /** Total consumption in `stockUom` across `lookbackDays`. */
  lookbackConsumptionQty?: Decimal.Value;
  /** Window length in days for `lookbackConsumptionQty` (default 14). */
  lookbackDays?: number;
  /** Supplier purchasing UoM (defaults to `stockUom`). */
  purchaseUom?: UomDefinition;
  /** Pack increment in `purchaseUom` for ceiling rounding (default 1). */
  packMultiple?: Decimal.Value;
  /** Minimum order quantity floor (in `moqUom`, defaulting to `purchaseUom`). */
  moqQty?: Decimal.Value;
  moqUom?: UomDefinition;
  /** Preferred supplier cost in integer cents per 1 `purchaseUom`. */
  purchaseUnitCostCents?: Cents;
  /** Fallback AVCO cost in integer cents per 1 `stockUom`. */
  avgUnitCostCents?: Cents;
  avgCostSubCents?: number;
}

export interface ReorderSuggestion {
  itemId: string;
  itemName?: string;
  urgency: ReorderUrgency;
  stockUom: UomDefinition;
  purchaseUom: UomDefinition;
  onHandQty: Decimal;
  incomingQty: Decimal;
  outgoingQty: Decimal;
  forecastedAvailability: Decimal;
  dailyDemandQty: Decimal;
  leadDays: number;
  arrivalProjection: Decimal;
  minQty: Decimal;
  maxQty: Decimal;
  rawShortageStockQty: Decimal;
  suggestedPurchaseQty: Decimal;
  suggestedStockQty: Decimal;
  estimatedCostCents: Cents;
  daysOfStockRemaining: Decimal | null;
}

export interface ReorderSuggestionsResult {
  suggestions: ReorderSuggestion[];
  totalEstimatedCostCents: Cents;
  countsByUrgency: Record<ReorderUrgency, number>;
  evaluatedCount: number;
}

const URGENCY_RANK: Record<ReorderUrgency, number> = {
  STOCKOUT: 0,
  BELOW_MIN: 1,
  LEAD_RISK: 2,
};

function parseFiniteDecimal(value: Decimal.Value, label: string): Decimal {
  let d: Decimal;
  try {
    d = new Decimal(value);
  } catch {
    throw new ReorderValidationError(`Cantidad inválida para ${label}`);
  }
  if (!d.isFinite()) {
    throw new ReorderValidationError(`${label} debe ser finito`);
  }
  return d.isZero() ? new Decimal(0) : d;
}

function parseNonNegativeDecimal(value: Decimal.Value, label: string): Decimal {
  const d = parseFiniteDecimal(value, label);
  if (d.lt(0)) {
    throw new ReorderValidationError(`${label} no puede ser negativo`);
  }
  return d;
}

function parsePositiveDecimal(value: Decimal.Value, label: string): Decimal {
  const d = parseFiniteDecimal(value, label);
  if (d.lte(0)) {
    throw new ReorderValidationError(`${label} debe ser mayor a 0`);
  }
  return d;
}

function resolveDailyDemand(item: ReorderRuleItemInput): Decimal {
  if (item.dailyDemandQty !== undefined) {
    return parseNonNegativeDecimal(
      item.dailyDemandQty,
      `Item(${item.itemId}).dailyDemandQty`
    );
  }
  if (item.lookbackConsumptionQty !== undefined) {
    const total = parseNonNegativeDecimal(
      item.lookbackConsumptionQty,
      `Item(${item.itemId}).lookbackConsumptionQty`
    );
    const days = item.lookbackDays ?? 14;
    if (!Number.isFinite(days) || days <= 0) {
      throw new ReorderValidationError(
        `Item(${item.itemId}).lookbackDays debe ser mayor a 0`
      );
    }
    const demand = total.div(days);
    return demand.isZero() ? new Decimal(0) : demand;
  }
  return new Decimal(0);
}

function estimateSuggestionCostCents(
  item: ReorderRuleItemInput,
  suggestedPurchaseQty: Decimal,
  suggestedStockQty: Decimal
): Cents {
  if (item.purchaseUnitCostCents !== undefined) {
    const unitCents = assertNonNegativeCents(
      item.purchaseUnitCostCents,
      `Item(${item.itemId}).purchaseUnitCostCents`
    );
    return normalizeZero(
      suggestedPurchaseQty
        .mul(unitCents)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
        .toNumber()
    );
  }
  if (item.avgUnitCostCents !== undefined) {
    return computeAvcoLineCost(
      suggestedStockQty,
      item.avgUnitCostCents,
      item.avgCostSubCents ?? 0
    ).totalCostCents;
  }
  return 0;
}

/**
 * Evaluates a single inventory item against its reorder rule and demand window.
 * Returns `null` when projected stock is healthy.
 */
export function evaluateItemReorder(
  item: ReorderRuleItemInput
): ReorderSuggestion | null {
  const onHandQty = parseFiniteDecimal(
    item.onHandQty,
    `Item(${item.itemId}).onHandQty`
  );
  const incomingQty = parseNonNegativeDecimal(
    item.incomingQty ?? 0,
    `Item(${item.itemId}).incomingQty`
  );
  const outgoingQty = parseNonNegativeDecimal(
    item.outgoingQty ?? 0,
    `Item(${item.itemId}).outgoingQty`
  );
  const minQty = parseNonNegativeDecimal(
    item.minQty,
    `Item(${item.itemId}).minQty`
  );
  const maxQty = parseNonNegativeDecimal(
    item.maxQty ?? minQty,
    `Item(${item.itemId}).maxQty`
  );
  if (maxQty.lt(minQty)) {
    throw new ReorderValidationError(
      `Item(${item.itemId}).maxQty debe ser >= minQty`
    );
  }

  const leadDays = item.leadDays ?? 0;
  if (!Number.isFinite(leadDays) || leadDays < 0) {
    throw new ReorderValidationError(
      `Item(${item.itemId}).leadDays no puede ser negativo`
    );
  }

  const packMultiple = parsePositiveDecimal(
    item.packMultiple ?? 1,
    `Item(${item.itemId}).packMultiple`
  );
  const moqQty = parseNonNegativeDecimal(
    item.moqQty ?? 0,
    `Item(${item.itemId}).moqQty`
  );

  const forecastedRaw = onHandQty.plus(incomingQty).minus(outgoingQty);
  const forecastedAvailability = forecastedRaw.isZero()
    ? new Decimal(0)
    : forecastedRaw;
  const dailyDemandQty = resolveDailyDemand(item);
  const arrivalRaw = forecastedAvailability.minus(dailyDemandQty.mul(leadDays));
  const arrivalProjection = arrivalRaw.isZero() ? new Decimal(0) : arrivalRaw;

  const isZeroRule = minQty.isZero() && maxQty.isZero();
  const needsReorder = isZeroRule
    ? forecastedAvailability.lt(0)
    : forecastedAvailability.lt(minQty) ||
      arrivalProjection.lt(minQty) ||
      forecastedAvailability.lte(0);

  if (!needsReorder) {
    return null;
  }

  let urgency: ReorderUrgency;
  if (onHandQty.lte(0) || forecastedAvailability.lte(0)) {
    urgency = "STOCKOUT";
  } else if (forecastedAvailability.lt(minQty)) {
    urgency = "BELOW_MIN";
  } else {
    urgency = "LEAD_RISK";
  }

  const purchaseUom = item.purchaseUom ?? item.stockUom;
  const uomContext = { stockUom: item.stockUom, aliases: item.aliases };

  const rawShortageStockQty = Decimal.max(
    0,
    maxQty.minus(arrivalProjection)
  );
  const rawPurchaseQty = convertQuantity({
    qty: rawShortageStockQty,
    fromUom: item.stockUom,
    toUom: purchaseUom,
    item: uomContext,
  });

  const ceiledPurchaseQty = rawPurchaseQty.gt(0)
    ? rawPurchaseQty.div(packMultiple).ceil().mul(packMultiple)
    : new Decimal(0);

  let moqCeiledPurchaseQty = new Decimal(0);
  if (moqQty.gt(0)) {
    const moqInPurchase = convertQuantity({
      qty: moqQty,
      fromUom: item.moqUom ?? purchaseUom,
      toUom: purchaseUom,
      item: uomContext,
    });
    moqCeiledPurchaseQty = moqInPurchase
      .div(packMultiple)
      .ceil()
      .mul(packMultiple);
  }

  const suggestedPurchaseQty = Decimal.max(
    ceiledPurchaseQty,
    moqCeiledPurchaseQty
  );
  const suggestedStockQty = convertQuantity({
    qty: suggestedPurchaseQty,
    fromUom: purchaseUom,
    toUom: item.stockUom,
    item: uomContext,
  });

  const estimatedCostCents = estimateSuggestionCostCents(
    item,
    suggestedPurchaseQty,
    suggestedStockQty
  );

  const daysOfStockRemaining = dailyDemandQty.gt(0)
    ? Decimal.max(0, forecastedAvailability)
        .div(dailyDemandQty)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    : null;

  return {
    itemId: item.itemId,
    itemName: item.itemName,
    urgency,
    stockUom: item.stockUom,
    purchaseUom,
    onHandQty,
    incomingQty,
    outgoingQty,
    forecastedAvailability,
    dailyDemandQty,
    leadDays,
    arrivalProjection,
    minQty,
    maxQty,
    rawShortageStockQty,
    suggestedPurchaseQty,
    suggestedStockQty,
    estimatedCostCents,
    daysOfStockRemaining,
  };
}

/**
 * Evaluates all inventory items and returns prioritized reorder suggestions
 * sorted by urgency (`STOCKOUT` -> `BELOW_MIN` -> `LEAD_RISK`) and itemId.
 */
export function computeReorderSuggestions(
  items: readonly ReorderRuleItemInput[]
): ReorderSuggestionsResult {
  const suggestions: ReorderSuggestion[] = [];
  const countsByUrgency: Record<ReorderUrgency, number> = {
    STOCKOUT: 0,
    BELOW_MIN: 0,
    LEAD_RISK: 0,
  };
  let totalEstimatedCostCents = 0;

  for (const item of items) {
    const suggestion = evaluateItemReorder(item);
    if (!suggestion) continue;
    suggestions.push(suggestion);
    countsByUrgency[suggestion.urgency] += 1;
    totalEstimatedCostCents += suggestion.estimatedCostCents;
  }

  suggestions.sort((a, b) => {
    const rankDiff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (rankDiff !== 0) return rankDiff;
    return a.itemId.localeCompare(b.itemId);
  });

  return {
    suggestions,
    totalEstimatedCostCents: normalizeZero(totalEstimatedCostCents),
    countsByUrgency,
    evaluatedCount: items.length,
  };
}
