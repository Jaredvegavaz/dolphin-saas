import Decimal from "decimal.js";
import { z } from "zod";

export const CentsSchema = z.number().int().safe();
export type Cents = z.infer<typeof CentsSchema>;

export const NonNegativeCentsSchema = z.number().int().safe().min(0);
export type NonNegativeCents = z.infer<typeof NonNegativeCentsSchema>;

export const BasisPointsSchema = z.number().int().safe();
export type BasisPoints = z.infer<typeof BasisPointsSchema>;

export const CashRoundingMethodSchema = z.enum(["HALF_UP", "UP", "DOWN"]);
export type CashRoundingMethod = z.infer<typeof CashRoundingMethodSchema>;

export const CashRoundingRuleSchema = z.object({
  incrementCents: z.number().int().positive(),
  method: CashRoundingMethodSchema,
});
export type CashRoundingRule = z.infer<typeof CashRoundingRuleSchema>;

export function toDecimal(value: Decimal.Value): Decimal {
  return new Decimal(value);
}

export function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

export function assertCents(value: number, label = "amount"): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Invalid integer cents for ${label}: ${String(value)}`);
  }
  return normalizeZero(value);
}

export function assertNonNegativeCents(value: number, label = "amount"): Cents {
  const cents = assertCents(value, label);
  if (cents < 0) {
    throw new Error(`Negative cents not allowed for ${label}: ${cents}`);
  }
  return cents;
}

export function toCentsFromPesos(pesos: Decimal.Value): Cents {
  const rounded = new Decimal(pesos)
    .mul(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  return assertCents(rounded, "pesos");
}

export function addCents(...amounts: readonly Cents[]): Cents {
  let total = 0;
  for (const amount of amounts) {
    total += assertCents(amount, "addCents");
  }
  return assertCents(total, "addCents result");
}

export function subtractCents(a: Cents, b: Cents): Cents {
  return assertCents(assertCents(a, "minuend") - assertCents(b, "subtrahend"), "subtractCents");
}

export function sumCents(amounts: readonly Cents[]): Cents {
  return addCents(...amounts);
}

export function multiplyCentsByQty(
  unitCents: Cents,
  qty: Decimal.Value,
  roundingMode: Decimal.Rounding = Decimal.ROUND_HALF_UP
): Cents {
  const safeUnit = assertCents(unitCents, "unitCents");
  const result = new Decimal(safeUnit)
    .mul(qty)
    .toDecimalPlaces(0, roundingMode)
    .toNumber();
  return assertCents(result, "multiplyCentsByQty");
}

export function applyBasisPoints(
  amountCents: Cents,
  rateBps: BasisPoints,
  roundingMode: Decimal.Rounding = Decimal.ROUND_HALF_UP
): Cents {
  const safeAmount = assertCents(amountCents, "amountCents");
  const safeRate = assertCents(rateBps, "rateBps");
  const result = new Decimal(safeAmount)
    .mul(safeRate)
    .div(10000)
    .toDecimalPlaces(0, roundingMode)
    .toNumber();
  return assertCents(result, "applyBasisPoints");
}

export function applyDiscountBps(amountCents: Cents, discountBps: BasisPoints): Cents {
  const safeRate = assertCents(discountBps, "discountBps");
  if (safeRate < 0 || safeRate > 10000) {
    throw new Error(`Discount bps must be between 0 and 10000, received ${safeRate}`);
  }
  const discount = applyBasisPoints(amountCents, safeRate, Decimal.ROUND_HALF_UP);
  return subtractCents(amountCents, discount);
}

/**
 * Splits `totalCents` across `parts` equal shares, distributing remainder
 * centavos one-by-one from the first share so the sum equals `totalCents`.
 */
export function splitEquallyCents(totalCents: Cents, parts: number): Cents[] {
  if (!Number.isSafeInteger(parts) || parts < 1) {
    throw new Error("El número de partes debe ser al menos 1");
  }
  const safeTotal = assertNonNegativeCents(totalCents, "totalCents");
  if (safeTotal === 0) {
    return Array.from({ length: parts }, () => 0);
  }

  const base = Math.floor(safeTotal / parts);
  const remainder = safeTotal % parts;
  return Array.from({ length: parts }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

/**
 * Splits `totalCents` proportionally by `weights`, absorbing any rounding
 * remainder on the last entry (or uniform weights when total weight is zero).
 */
export function distributeCents(
  totalCents: Cents,
  weights: readonly number[],
  absorbRemainderOn: "first" | "last" = "last"
): Cents[] {
  const safeTotal = assertCents(totalCents, "totalCents");
  if (weights.length === 0) {
    return [];
  }
  if (weights.length === 1) {
    return [safeTotal];
  }

  const decWeights = weights.map((w) => {
    const d = new Decimal(w);
    if (d.isNegative()) {
      throw new Error(`Negative weight not allowed: ${w}`);
    }
    return d;
  });

  const weightSum = decWeights.reduce((acc, w) => acc.plus(w), new Decimal(0));
  const effectiveWeights = weightSum.isZero()
    ? decWeights.map(() => new Decimal(1))
    : decWeights;
  const effectiveSum = weightSum.isZero() ? new Decimal(weights.length) : weightSum;

  const shares: Cents[] = new Array<number>(weights.length).fill(0);
  let allocated = 0;

  if (absorbRemainderOn === "last") {
    for (let i = 0; i < effectiveWeights.length - 1; i++) {
      const w = effectiveWeights[i]!;
      const rawShare = new Decimal(safeTotal)
        .mul(w)
        .div(effectiveSum)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
        .toNumber();
      const clamped =
        safeTotal >= 0
          ? Math.min(safeTotal - allocated, Math.max(0, rawShare))
          : Math.max(safeTotal - allocated, Math.min(0, rawShare));
      shares[i] = normalizeZero(clamped);
      allocated += clamped;
    }
    shares[effectiveWeights.length - 1] = normalizeZero(safeTotal - allocated);
    return shares;
  }

  for (let i = 1; i < effectiveWeights.length; i++) {
    const w = effectiveWeights[i]!;
    const rawShare = new Decimal(safeTotal)
      .mul(w)
      .div(effectiveSum)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
    const clamped =
      safeTotal >= 0
        ? Math.min(safeTotal - allocated, Math.max(0, rawShare))
        : Math.max(safeTotal - allocated, Math.min(0, rawShare));
    shares[i] = normalizeZero(clamped);
    allocated += clamped;
  }
  shares[0] = normalizeZero(safeTotal - allocated);
  return shares;
}

const mxnFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCentsToMxn(
  cents: Cents,
  options?: { showPlusSign?: boolean }
): string {
  const safe = assertCents(cents, "formatCentsToMxn");
  const absFormatted = mxnFormatter.format(Math.abs(safe) / 100);
  if (safe < 0) {
    return `-${absFormatted}`;
  }
  if (safe > 0 && options?.showPlusSign) {
    return `+${absFormatted}`;
  }
  return absFormatted;
}

export interface CashChangeResult {
  isValid: boolean;
  changeCents: number;
  error?: string;
}

export function calculateCashChange(
  totalCents: Cents,
  amountReceivedCents: Cents
): CashChangeResult {
  const safeTotal = assertCents(totalCents, "totalCents");
  const safeReceived = assertCents(amountReceivedCents, "amountReceivedCents");

  if (safeTotal < 0) {
    return {
      isValid: false,
      changeCents: 0,
      error: "El total de la orden no puede ser negativo",
    };
  }
  if (safeReceived < safeTotal) {
    return {
      isValid: false,
      changeCents: 0,
      error: `El monto recibido (${formatCentsToMxn(safeReceived)}) es insuficiente para cubrir el total (${formatCentsToMxn(safeTotal)})`,
    };
  }

  return {
    isValid: true,
    changeCents: normalizeZero(safeReceived - safeTotal),
  };
}

function toDecimalRounding(method: CashRoundingMethod): Decimal.Rounding {
  switch (method) {
    case "HALF_UP":
      return Decimal.ROUND_HALF_UP;
    case "UP":
      return Decimal.ROUND_UP;
    case "DOWN":
      return Decimal.ROUND_DOWN;
  }
}

export function roundCashAmount(
  amountCents: Cents,
  rule: CashRoundingRule
): { roundedCents: Cents; roundingDiffCents: Cents } {
  const safeAmount = assertCents(amountCents, "amountCents");
  const parsedRule = CashRoundingRuleSchema.parse(rule);

  if (parsedRule.incrementCents === 1) {
    return { roundedCents: safeAmount, roundingDiffCents: 0 };
  }

  const rounded = new Decimal(safeAmount)
    .div(parsedRule.incrementCents)
    .toDecimalPlaces(0, toDecimalRounding(parsedRule.method))
    .mul(parsedRule.incrementCents)
    .toNumber();

  const normalizedRounded = normalizeZero(rounded);
  return {
    roundedCents: normalizedRounded,
    roundingDiffCents: subtractCents(normalizedRounded, safeAmount),
  };
}

export interface OrderCashRoundingInput {
  totalCents: Cents;
  nonCashPaidCents?: Cents;
  rule: CashRoundingRule | null;
  onlyRoundCashMethod: boolean;
}

export interface OrderCashRoundingResult {
  roundedOrderTotalCents: Cents;
  cashDueCents: Cents;
  roundingDiffCents: Cents;
}

/**
 * Applies cash rounding either to the whole order or only to the remaining cash
 * tender after non-cash payments (`onlyRoundCashMethod` mixed-tender rule).
 */
export function applyOrderCashRounding(
  input: OrderCashRoundingInput
): OrderCashRoundingResult {
  const totalCents = assertCents(input.totalCents, "totalCents");
  const nonCashPaidCents = assertCents(input.nonCashPaidCents ?? 0, "nonCashPaidCents");

  if (!input.rule || input.rule.incrementCents <= 1) {
    return {
      roundedOrderTotalCents: totalCents,
      cashDueCents: subtractCents(totalCents, nonCashPaidCents),
      roundingDiffCents: 0,
    };
  }

  if (input.onlyRoundCashMethod) {
    const rawResidual = subtractCents(totalCents, nonCashPaidCents);
    if (rawResidual === 0) {
      return {
        roundedOrderTotalCents: totalCents,
        cashDueCents: 0,
        roundingDiffCents: 0,
      };
    }
    const { roundedCents, roundingDiffCents } = roundCashAmount(rawResidual, input.rule);
    return {
      roundedOrderTotalCents: addCents(totalCents, roundingDiffCents),
      cashDueCents: roundedCents,
      roundingDiffCents,
    };
  }

  const { roundedCents, roundingDiffCents } = roundCashAmount(totalCents, input.rule);
  return {
    roundedOrderTotalCents: roundedCents,
    cashDueCents: subtractCents(roundedCents, nonCashPaidCents),
    roundingDiffCents,
  };
}

export function isCashPaymentMultiple(
  cashAmountCents: Cents,
  rule: CashRoundingRule | null
): boolean {
  const safe = assertCents(cashAmountCents, "cashAmountCents");
  if (!rule || rule.incrementCents <= 1) {
    return true;
  }
  const parsed = CashRoundingRuleSchema.parse(rule);
  return safe % parsed.incrementCents === 0;
}
