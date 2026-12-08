import Decimal from "decimal.js";
import { z } from "zod";
import {
  BasisPointsSchema,
  Cents,
  CentsSchema,
  applyBasisPoints,
  assertNonNegativeCents,
  normalizeZero,
} from "../money/index";

export const PricelistScopeSchema = z.enum(["VARIANT", "ITEM", "CATEGORY", "ALL"]);
export type PricelistScope = z.infer<typeof PricelistScopeSchema>;

export const PricelistComputeTypeSchema = z.enum(["FIXED", "PERCENT_DISCOUNT", "FORMULA"]);
export type PricelistComputeType = z.infer<typeof PricelistComputeTypeSchema>;

export const PricelistRuleSchema = z.object({
  id: z.string().min(1),
  scope: PricelistScopeSchema,
  targetId: z.string().min(1).optional(),
  minQty: z.union([z.number(), z.string()]).default(1),
  startsAt: z.date().nullable().optional(),
  endsAt: z.date().nullable().optional(),
  computeType: PricelistComputeTypeSchema,
  fixedPriceCents: CentsSchema.optional(),
  discountBps: BasisPointsSchema.optional(),
  surchargeCents: CentsSchema.default(0),
  roundingCents: z.number().int().positive().optional(),
});
export type PricelistRule = z.infer<typeof PricelistRuleSchema>;

export interface PricelistResolutionInput {
  pricelistActive: boolean;
  rules: readonly PricelistRule[];
  menuItemId: string;
  variantId?: string | null;
  categoryIds: readonly string[];
  categoryParentMap?: Readonly<Record<string, string | null | undefined>>;
  basePriceCents: Cents;
  qty?: Decimal.Value;
  now?: Date;
}

export interface PricelistResolutionResult {
  unitPriceCents: Cents;
  matchedRuleId: string | null;
  matchedScope: PricelistScope | null;
}

function collectCategoryHierarchy(
  categoryIds: readonly string[],
  parentMap: Readonly<Record<string, string | null | undefined>> | undefined
): string[] {
  const ordered: string[] = [];
  const visited = new Set<string>();
  const queue = [...categoryIds];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    ordered.push(id);
    const parentId = parentMap?.[id];
    if (parentId && !visited.has(parentId)) {
      queue.push(parentId);
    }
  }
  return ordered;
}

function computePriceFromRule(basePriceCents: Cents, rule: PricelistRule): Cents {
  let price: Cents;
  if (rule.computeType === "FIXED") {
    if (rule.fixedPriceCents === undefined) {
      throw new Error(`Pricelist rule ${rule.id} missing fixedPriceCents`);
    }
    price = assertNonNegativeCents(rule.fixedPriceCents, "fixedPriceCents");
  } else if (rule.computeType === "PERCENT_DISCOUNT") {
    const discount = applyBasisPoints(basePriceCents, rule.discountBps ?? 0, Decimal.ROUND_HALF_UP);
    price = Math.max(0, basePriceCents - discount);
  } else {
    const discount = applyBasisPoints(basePriceCents, rule.discountBps ?? 0, Decimal.ROUND_HALF_UP);
    price = Math.max(0, basePriceCents - discount + (rule.surchargeCents ?? 0));
  }

  if (rule.roundingCents && rule.roundingCents > 1) {
    price = new Decimal(price)
      .div(rule.roundingCents)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .mul(rule.roundingCents)
      .toNumber();
  }

  return normalizeZero(price);
}

/**
 * Resolves unit price across the 4-level hierarchy:
 * `VARIANT -> ITEM -> CATEGORY (closest to root) -> ALL`.
 */
export function resolvePricelistPrice(
  input: PricelistResolutionInput
): PricelistResolutionResult {
  const basePrice = assertNonNegativeCents(input.basePriceCents, "basePriceCents");
  if (!input.pricelistActive || input.rules.length === 0) {
    return { unitPriceCents: basePrice, matchedRuleId: null, matchedScope: null };
  }

  const qty = new Decimal(input.qty ?? 1);
  const now = input.now ?? new Date();

  const eligibleRules = input.rules.filter((rule) => {
    if (qty.lt(rule.minQty)) return false;
    if (rule.startsAt && now < rule.startsAt) return false;
    if (rule.endsAt && now > rule.endsAt) return false;
    return true;
  });

  if (input.variantId) {
    const variantMatch = eligibleRules.find(
      (r) => r.scope === "VARIANT" && r.targetId === input.variantId
    );
    if (variantMatch) {
      return {
        unitPriceCents: computePriceFromRule(basePrice, variantMatch),
        matchedRuleId: variantMatch.id,
        matchedScope: "VARIANT",
      };
    }
  }

  const itemMatch = eligibleRules.find(
    (r) => r.scope === "ITEM" && r.targetId === input.menuItemId
  );
  if (itemMatch) {
    return {
      unitPriceCents: computePriceFromRule(basePrice, itemMatch),
      matchedRuleId: itemMatch.id,
      matchedScope: "ITEM",
    };
  }

  const categoryOrder = collectCategoryHierarchy(input.categoryIds, input.categoryParentMap);
  for (const catId of categoryOrder) {
    const catMatch = eligibleRules.find((r) => r.scope === "CATEGORY" && r.targetId === catId);
    if (catMatch) {
      return {
        unitPriceCents: computePriceFromRule(basePrice, catMatch),
        matchedRuleId: catMatch.id,
        matchedScope: "CATEGORY",
      };
    }
  }

  const globalMatch = eligibleRules.find((r) => r.scope === "ALL");
  if (globalMatch) {
    return {
      unitPriceCents: computePriceFromRule(basePrice, globalMatch),
      matchedRuleId: globalMatch.id,
      matchedScope: "ALL",
    };
  }

  return { unitPriceCents: basePrice, matchedRuleId: null, matchedScope: null };
}

/**
 * Resolves effective pricelist and fiscal position with preset override precedence:
 * `OrderPreset -> Customer -> TerminalConfig`.
 */
export function resolveOrderPricingContext(params: {
  configPricelistId?: string | null;
  configFiscalPositionId?: string | null;
  customerPricelistId?: string | null;
  customerFiscalPositionId?: string | null;
  presetPricelistId?: string | null;
  presetFiscalPositionId?: string | null;
}): {
  pricelistId: string | null;
  fiscalPositionId: string | null;
} {
  return {
    pricelistId:
      params.presetPricelistId ?? params.customerPricelistId ?? params.configPricelistId ?? null,
    fiscalPositionId:
      params.presetFiscalPositionId ??
      params.customerFiscalPositionId ??
      params.configFiscalPositionId ??
      null,
  };
}
