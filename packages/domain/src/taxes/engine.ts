import Decimal from "decimal.js";
import { Cents, assertCents, distributeCents, normalizeZero } from "../money/index";
import type { FiscalPosition, TaxCategory, TaxDefinition } from "./presets";

export interface TaxableOrderLineInput {
  lineId: string;
  unitPriceCents: Cents;
  qty: Decimal.Value;
  discountBps?: number;
  taxes: readonly TaxDefinition[];
}

export interface TaxGroupTotal {
  taxId: string;
  name: string;
  receiptLabel: string;
  taxCategory: TaxCategory;
  rateBps: number;
  isExempt: boolean;
  baseCents: Cents;
  taxCents: Cents;
}

export interface ComputedTaxLineResult {
  lineId: string;
  subtotalExclCents: Cents;
  subtotalInclCents: Cents;
  taxCents: Cents;
  appliedTaxIds: string[];
}

export interface OrderTaxComputationResult {
  lines: ComputedTaxLineResult[];
  taxGroups: TaxGroupTotal[];
  amountSubtotalCents: Cents;
  amountTaxCents: Cents;
  amountTotalCents: Cents;
}

export interface ServiceFeeAllocationInput {
  amountCents: Cents;
  priceInclude?: boolean;
}

interface RawLineTaxEvaluation {
  lineId: string;
  baseDecimal: Decimal;
  totalInclDecimal: Decimal;
  perTax: Array<{
    tax: TaxDefinition;
    baseDecimal: Decimal;
    taxDecimal: Decimal;
  }>;
  hasPriceInclude: boolean;
  hasPriceExclude: boolean;
}

function sortTaxesDeterministically(taxes: readonly TaxDefinition[]): TaxDefinition[] {
  return [...taxes].sort((a, b) => {
    if (a.sequence !== b.sequence) return a.sequence - b.sequence;
    return a.id.localeCompare(b.id);
  });
}

function roundDecimalCents(value: Decimal): Cents {
  return normalizeZero(value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber());
}

/**
 * Evaluates a single order line in high-precision `Decimal` without rounding,
 * solving exact base extraction for any mix of `priceInclude` and cascading
 * (`includeBaseAmount` -> `isBaseAffected`) taxes via linear coefficients.
 */
function evaluateLineRaw(input: TaxableOrderLineInput): RawLineTaxEvaluation {
  const unitCents = assertCents(input.unitPriceCents, "unitPriceCents");
  const qty = new Decimal(input.qty);
  const discountBps = input.discountBps ?? 0;
  if (!Number.isSafeInteger(discountBps) || discountBps < 0 || discountBps > 10000) {
    throw new Error(`Invalid discountBps: ${discountBps}`);
  }

  const orderedTaxes = sortTaxesDeterministically(input.taxes);
  const rawLineAmount = new Decimal(unitCents)
    .mul(qty)
    .mul(new Decimal(10000).minus(discountBps))
    .div(10000);

  let addedCoeff = new Decimal(0);
  let addedConst = new Decimal(0);
  let inclCoeff = new Decimal(0);
  let inclConst = new Decimal(0);

  const taxSpecs = orderedTaxes.map((tax) => {
    const effCoeff = new Decimal(1).plus(tax.isBaseAffected ? addedCoeff : 0);
    const effConst = tax.isBaseAffected ? addedConst : new Decimal(0);
    let tCoeff = new Decimal(0);
    let tConst = new Decimal(0);

    if (!tax.isExempt) {
      if (tax.amountType === "FIXED") {
        tConst = new Decimal(tax.fixedCents ?? 0).mul(qty);
      } else {
        const rate = new Decimal(tax.rateBps).div(10000);
        tCoeff = effCoeff.mul(rate);
        tConst = effConst.mul(rate);
      }
    }

    if (tax.includeBaseAmount) {
      addedCoeff = addedCoeff.plus(tCoeff);
      addedConst = addedConst.plus(tConst);
    }
    if (tax.priceInclude) {
      inclCoeff = inclCoeff.plus(tCoeff);
      inclConst = inclConst.plus(tConst);
    }

    return { tax, effCoeff, effConst, tCoeff, tConst };
  });

  const denom = new Decimal(1).plus(inclCoeff);
  if (denom.lte(0)) {
    throw new Error(`Invalid tax denominator (${denom.toString()}) for line ${input.lineId}`);
  }

  const baseDecimal = rawLineAmount.minus(inclConst).div(denom);
  let totalTaxDecimal = new Decimal(0);

  const perTax = taxSpecs.map((spec) => {
    const taxBase = spec.effCoeff.mul(baseDecimal).plus(spec.effConst);
    const taxAmount = spec.tCoeff.mul(baseDecimal).plus(spec.tConst);
    totalTaxDecimal = totalTaxDecimal.plus(taxAmount);
    return { tax: spec.tax, baseDecimal: taxBase, taxDecimal: taxAmount };
  });

  return {
    lineId: input.lineId,
    baseDecimal,
    totalInclDecimal: baseDecimal.plus(totalTaxDecimal),
    perTax,
    hasPriceInclude: orderedTaxes.some((t) => t.priceInclude),
    hasPriceExclude: orderedTaxes.some((t) => !t.priceInclude),
  };
}

/**
 * Resolves effective taxes after applying a `FiscalPosition` mapping.
 * When `preserveIncludedPrice` is `false`, adjusts tax-included catalog price
 * so the net tax-excluded base remains unchanged.
 */
export function resolveFiscalPositionTaxes(params: {
  taxes: readonly TaxDefinition[];
  fiscalPosition: FiscalPosition | null;
  taxCatalog: ReadonlyMap<string, TaxDefinition>;
  unitPriceCents: Cents;
  preserveIncludedPrice?: boolean;
}): { effectiveTaxes: TaxDefinition[]; adjustedUnitPriceCents: Cents } {
  const safePrice = assertCents(params.unitPriceCents, "unitPriceCents");
  const preservePrice = params.preserveIncludedPrice ?? true;

  if (!params.fiscalPosition) {
    return {
      effectiveTaxes: sortTaxesDeterministically(params.taxes),
      adjustedUnitPriceCents: safePrice,
    };
  }

  const mapBySource = new Map<string, string | null>();
  for (const mapping of params.fiscalPosition.maps) {
    mapBySource.set(mapping.sourceTaxId, mapping.destTaxId);
  }

  const seenIds = new Set<string>();
  const resolved: TaxDefinition[] = [];

  for (const sourceTax of params.taxes) {
    if (!mapBySource.has(sourceTax.id)) {
      if (!seenIds.has(sourceTax.id)) {
        seenIds.add(sourceTax.id);
        resolved.push(sourceTax);
      }
      continue;
    }

    const destId = mapBySource.get(sourceTax.id) ?? null;
    if (destId === null) continue;

    const destTax = params.taxCatalog.get(destId);
    if (!destTax) {
      throw new Error(`FiscalPosition destination tax not found in catalog: ${destId}`);
    }
    if (!seenIds.has(destTax.id)) {
      seenIds.add(destTax.id);
      resolved.push(destTax);
    }
  }

  const sortedEffective = sortTaxesDeterministically(resolved);
  if (preservePrice) {
    return { effectiveTaxes: sortedEffective, adjustedUnitPriceCents: safePrice };
  }

  const origEval = evaluateLineRaw({
    lineId: "__fp_probe__",
    unitPriceCents: safePrice,
    qty: 1,
    taxes: params.taxes.filter((t) => t.priceInclude),
  });
  const netBase = origEval.baseDecimal;

  let addedCoeff = new Decimal(0);
  let addedConst = new Decimal(0);
  let destInclSum = new Decimal(0);

  for (const tax of sortedEffective) {
    const effBase = netBase.plus(
      tax.isBaseAffected ? addedCoeff.mul(netBase).plus(addedConst) : 0
    );
    let taxAmt = new Decimal(0);
    if (!tax.isExempt) {
      taxAmt =
        tax.amountType === "FIXED"
          ? new Decimal(tax.fixedCents ?? 0)
          : effBase.mul(tax.rateBps).div(10000);
    }
    if (tax.includeBaseAmount && !tax.isExempt) {
      if (tax.amountType === "PERCENT") {
        addedCoeff = addedCoeff.plus(
          new Decimal(tax.isBaseAffected ? addedCoeff.plus(1) : 1).mul(tax.rateBps).div(10000)
        );
      } else {
        addedConst = addedConst.plus(tax.fixedCents ?? 0);
      }
    }
    if (tax.priceInclude) {
      destInclSum = destInclSum.plus(taxAmt);
    }
  }

  return {
    effectiveTaxes: sortedEffective,
    adjustedUnitPriceCents: roundDecimalCents(netBase.plus(destInclSum)),
  };
}

/**
 * Computes deterministic `round_globally` order taxes with 1-centavo reconciliation
 * across order lines so `amountSubtotalCents + amountTaxCents === amountTotalCents`
 * and `sum(lines) === orderTotals`.
 */
export function computeOrderTaxes(
  lines: readonly TaxableOrderLineInput[],
  options?: { serviceFee?: ServiceFeeAllocationInput | null }
): OrderTaxComputationResult {
  if (lines.length === 0) {
    const fee = options?.serviceFee ? assertCents(options.serviceFee.amountCents, "serviceFee") : 0;
    return {
      lines: [],
      taxGroups: [],
      amountSubtotalCents: fee,
      amountTaxCents: 0,
      amountTotalCents: fee,
    };
  }

  const evaluations = lines.map(evaluateLineRaw);
  const groupAcc = new Map<
    string,
    { tax: TaxDefinition; baseDecimal: Decimal; taxDecimal: Decimal }
  >();

  let totalBaseDecimal = new Decimal(0);
  let totalInclDecimal = new Decimal(0);
  let anyInclude = false;
  let anyExclude = false;

  for (const ev of evaluations) {
    totalBaseDecimal = totalBaseDecimal.plus(ev.baseDecimal);
    totalInclDecimal = totalInclDecimal.plus(ev.totalInclDecimal);
    if (ev.hasPriceInclude) anyInclude = true;
    if (ev.hasPriceExclude) anyExclude = true;

    for (const entry of ev.perTax) {
      const existing = groupAcc.get(entry.tax.id);
      if (existing) {
        existing.baseDecimal = existing.baseDecimal.plus(entry.baseDecimal);
        existing.taxDecimal = existing.taxDecimal.plus(entry.taxDecimal);
      } else {
        groupAcc.set(entry.tax.id, {
          tax: entry.tax,
          baseDecimal: entry.baseDecimal,
          taxDecimal: entry.taxDecimal,
        });
      }
    }
  }

  const feeCents = options?.serviceFee
    ? assertCents(options.serviceFee.amountCents, "serviceFee")
    : 0;
  if (feeCents !== 0) {
    const entries = Array.from(groupAcc.values());
    if (entries.length === 0) {
      totalBaseDecimal = totalBaseDecimal.plus(feeCents);
      totalInclDecimal = totalInclDecimal.plus(feeCents);
    } else {
      const weights = entries.map((e) => Math.max(0, e.baseDecimal.abs().toNumber()));
      const allocatedFeeShares = distributeCents(feeCents, weights, "last");
      const feeIsIncl = options?.serviceFee?.priceInclude ?? true;

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]!;
        const shareCents = allocatedFeeShares[i] ?? 0;
        if (shareCents === 0) continue;

        const feeEval = evaluateLineRaw({
          lineId: `__service_fee_${entry.tax.id}`,
          unitPriceCents: shareCents,
          qty: 1,
          taxes: [{ ...entry.tax, priceInclude: feeIsIncl }],
        });
        entry.baseDecimal = entry.baseDecimal.plus(feeEval.baseDecimal);
        entry.taxDecimal = entry.taxDecimal.plus(feeEval.perTax[0]?.taxDecimal ?? new Decimal(0));
        totalBaseDecimal = totalBaseDecimal.plus(feeEval.baseDecimal);
        totalInclDecimal = totalInclDecimal.plus(feeEval.totalInclDecimal);
      }
    }
  }

  const sortedGroups = Array.from(groupAcc.values()).sort((a, b) => {
    if (a.tax.sequence !== b.tax.sequence) return a.tax.sequence - b.tax.sequence;
    return a.tax.id.localeCompare(b.tax.id);
  });

  const taxGroups: TaxGroupTotal[] = sortedGroups.map((entry) => ({
    taxId: entry.tax.id,
    name: entry.tax.name,
    receiptLabel: entry.tax.receiptLabel ?? entry.tax.name,
    taxCategory: entry.tax.taxCategory,
    rateBps: entry.tax.rateBps,
    isExempt: entry.tax.isExempt,
    baseCents: roundDecimalCents(entry.baseDecimal),
    taxCents: entry.tax.isExempt ? 0 : roundDecimalCents(entry.taxDecimal),
  }));

  const amountTaxCents = taxGroups.reduce((sum, g) => sum + g.taxCents, 0);
  const amountTotalCents =
    !anyInclude && anyExclude
      ? normalizeZero(roundDecimalCents(totalBaseDecimal) + amountTaxCents)
      : roundDecimalCents(totalInclDecimal);
  const amountSubtotalCents =
    !anyInclude && anyExclude
      ? roundDecimalCents(totalBaseDecimal)
      : normalizeZero(amountTotalCents - amountTaxCents);

  const lineResults: ComputedTaxLineResult[] = evaluations.map((ev) => {
    const subtotalExclCents = roundDecimalCents(ev.baseDecimal);
    const subtotalInclCents = roundDecimalCents(ev.totalInclDecimal);
    return {
      lineId: ev.lineId,
      subtotalExclCents,
      subtotalInclCents,
      taxCents: normalizeZero(subtotalInclCents - subtotalExclCents),
      appliedTaxIds: ev.perTax.map((p) => p.tax.id),
    };
  });

  if (feeCents === 0 && lineResults.length > 0) {
    let targetIdx = lineResults.length - 1;
    for (let i = lineResults.length - 1; i >= 0; i--) {
      if (lineResults[i]!.subtotalInclCents !== 0) {
        targetIdx = i;
        break;
      }
    }
    const targetLine = lineResults[targetIdx]!;
    const exclDiff =
      amountSubtotalCents - lineResults.reduce((acc, l) => acc + l.subtotalExclCents, 0);
    const inclDiff =
      amountTotalCents - lineResults.reduce((acc, l) => acc + l.subtotalInclCents, 0);

    targetLine.subtotalExclCents = normalizeZero(targetLine.subtotalExclCents + exclDiff);
    targetLine.subtotalInclCents = normalizeZero(targetLine.subtotalInclCents + inclDiff);
    targetLine.taxCents = normalizeZero(
      targetLine.subtotalInclCents - targetLine.subtotalExclCents
    );
  }

  return {
    lines: lineResults,
    taxGroups,
    amountSubtotalCents,
    amountTaxCents,
    amountTotalCents,
  };
}
