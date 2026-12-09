import Decimal from "decimal.js";
import { Cents, assertNonNegativeCents, normalizeZero } from "../money/index";
import { SUB_CENTS_PER_CENT } from "./uom";

export class AvcoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AvcoError";
    Object.setPrototypeOf(this, AvcoError.prototype);
  }
}

export interface AvcoState {
  qty: Decimal.Value;
  avgUnitCostCents: Cents;
  avgCostSubCents?: number;
}

export interface ApplyAvcoIncomingInput {
  priorQty: Decimal.Value;
  priorAvgUnitCostCents: Cents;
  priorAvgCostSubCents?: number;
  incomingQty: Decimal.Value;
  /** Exact total integer cents paid for the incoming receipt (preferred). */
  incomingTotalCostCents?: Cents;
  /** Alternative unit cost in integer cents per stock unit. */
  incomingUnitCostCents?: Cents;
  /** Optional sub-cent remainder `[0, 9_999]` paired with `incomingUnitCostCents`. */
  incomingUnitCostSubCents?: number;
}

export interface ApplyAvcoIncomingResult {
  newQty: Decimal;
  avgUnitCostCents: Cents;
  avgCostSubCents: number;
  exactUnitCostCents: Decimal;
  /** Valuation in integer cents of positive ending stock (`0` when `newQty <= 0`). */
  inventoryValuationCents: Cents;
  /** True when `priorQty <= 0` triggered a clean cost reset to the incoming unit cost. */
  wasReset: boolean;
  /** Negative stock deficit cleared by this receipt (`0` if `priorQty >= 0`). */
  deficitClearedQty: Decimal;
}

export interface AvcoLineCostResult {
  exactCostCents: Decimal;
  totalCostCents: Cents;
}

function assertValidSubCents(value: number | undefined, label: string): number {
  const sub = value ?? 0;
  if (!Number.isSafeInteger(sub) || sub < 0 || sub >= SUB_CENTS_PER_CENT) {
    throw new AvcoError(
      `${label} debe ser un entero en [0, ${SUB_CENTS_PER_CENT - 1}], recibido ${String(value)}`
    );
  }
  return normalizeZero(sub);
}

function parseFiniteDecimal(value: Decimal.Value, label: string): Decimal {
  let d: Decimal;
  try {
    d = new Decimal(value);
  } catch {
    throw new AvcoError(`Cantidad inválida para ${label}`);
  }
  if (!d.isFinite()) {
    throw new AvcoError(`La cantidad para ${label} debe ser finita`);
  }
  return d.isZero() ? new Decimal(0) : d;
}

/**
 * Returns the exact unit cost in cents as a `Decimal` combining integer cents
 * and `10_000` sub-cent remainder.
 */
export function getAvcoUnitCostExactCents(
  avgUnitCostCents: Cents,
  avgCostSubCents = 0
): Decimal {
  const safeCents = assertNonNegativeCents(avgUnitCostCents, "avgUnitCostCents");
  const safeSub = assertValidSubCents(avgCostSubCents, "avgCostSubCents");
  return new Decimal(safeCents).plus(new Decimal(safeSub).div(SUB_CENTS_PER_CENT));
}

/**
 * Computes exact and rounded integer-cent valuation for consuming `qty` units
 * at `(avgUnitCostCents, avgCostSubCents)`.
 */
export function computeAvcoLineCost(
  qty: Decimal.Value,
  avgUnitCostCents: Cents,
  avgCostSubCents = 0
): AvcoLineCostResult {
  const parsedQty = parseFiniteDecimal(qty, "qty");
  const unitExact = getAvcoUnitCostExactCents(avgUnitCostCents, avgCostSubCents);
  const exactCostCents = parsedQty.mul(unitExact);
  return {
    exactCostCents: exactCostCents.isZero() ? new Decimal(0) : exactCostCents,
    totalCostCents: normalizeZero(
      exactCostCents.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
    ),
  };
}

/**
 * Updates AVCO unit cost upon an incoming stock receipt using `10_000` sub-cent
 * precision so small stock UoMs (`g`, `ml`) never truncate to 0.
 * When `priorQty <= 0`, resets the average unit cost cleanly to the incoming cost.
 */
export function applyAvcoIncoming(
  input: ApplyAvcoIncomingInput
): ApplyAvcoIncomingResult {
  const priorQty = parseFiniteDecimal(input.priorQty, "priorQty");
  const priorUnitCents = assertNonNegativeCents(
    input.priorAvgUnitCostCents,
    "priorAvgUnitCostCents"
  );
  const priorSubCents = assertValidSubCents(
    input.priorAvgCostSubCents,
    "priorAvgCostSubCents"
  );
  const incomingQty = parseFiniteDecimal(input.incomingQty, "incomingQty");
  if (incomingQty.lte(0)) {
    throw new AvcoError("incomingQty debe ser mayor a 0");
  }

  const hasTotalCost = input.incomingTotalCostCents !== undefined;
  const hasUnitCost = input.incomingUnitCostCents !== undefined;
  if (hasTotalCost === hasUnitCost) {
    throw new AvcoError(
      "Debe proporcionar exactamente uno de incomingTotalCostCents o incomingUnitCostCents"
    );
  }

  let incomingTotalSubCents: Decimal;
  if (hasTotalCost) {
    const totalCents = assertNonNegativeCents(
      input.incomingTotalCostCents!,
      "incomingTotalCostCents"
    );
    incomingTotalSubCents = new Decimal(totalCents).mul(SUB_CENTS_PER_CENT);
  } else {
    const unitCents = assertNonNegativeCents(
      input.incomingUnitCostCents!,
      "incomingUnitCostCents"
    );
    const unitSubCents = assertValidSubCents(
      input.incomingUnitCostSubCents,
      "incomingUnitCostSubCents"
    );
    incomingTotalSubCents = new Decimal(unitCents)
      .mul(SUB_CENTS_PER_CENT)
      .plus(unitSubCents)
      .mul(incomingQty);
  }

  const newQtyRaw = priorQty.plus(incomingQty);
  const newQty = newQtyRaw.isZero() ? new Decimal(0) : newQtyRaw;
  const wasReset = priorQty.lte(0);
  const deficitClearedQty = priorQty.lt(0)
    ? Decimal.min(priorQty.abs(), incomingQty)
    : new Decimal(0);

  let newUnitSubCentsExact: Decimal;
  if (wasReset) {
    newUnitSubCentsExact = incomingTotalSubCents.div(incomingQty);
  } else {
    const priorUnitSubCents = new Decimal(priorUnitCents)
      .mul(SUB_CENTS_PER_CENT)
      .plus(priorSubCents);
    const priorTotalSubCents = priorQty.mul(priorUnitSubCents);
    newUnitSubCentsExact = priorTotalSubCents
      .plus(incomingTotalSubCents)
      .div(newQty);
  }

  const roundedSubCents = newUnitSubCentsExact.toDecimalPlaces(
    0,
    Decimal.ROUND_HALF_UP
  );
  const avgUnitCostCents = normalizeZero(
    roundedSubCents.divToInt(SUB_CENTS_PER_CENT).toNumber()
  );
  const avgCostSubCents = normalizeZero(
    roundedSubCents.mod(SUB_CENTS_PER_CENT).toNumber()
  );
  const exactUnitCostCents = newUnitSubCentsExact.div(SUB_CENTS_PER_CENT);

  const inventoryValuationCents = newQty.gt(0)
    ? computeAvcoLineCost(newQty, avgUnitCostCents, avgCostSubCents).totalCostCents
    : 0;

  return {
    newQty,
    avgUnitCostCents,
    avgCostSubCents,
    exactUnitCostCents: exactUnitCostCents.isZero()
      ? new Decimal(0)
      : exactUnitCostCents,
    inventoryValuationCents,
    wasReset,
    deficitClearedQty,
  };
}
