import { describe, expect, it } from "vitest";
import {
  resolvePricelistPrice,
  resolveOrderPricingContext,
  type PricelistRule,
} from "./index";

describe("catalog-pricing: 4-level pricelist resolution & preset precedence", () => {
  const now = new Date("2026-10-14T18:00:00Z");
  const rules: PricelistRule[] = [
    {
      id: "r-all",
      scope: "ALL",
      minQty: 1,
      computeType: "PERCENT_DISCOUNT",
      discountBps: 1000,
      surchargeCents: 0,
    },
    {
      id: "r-cat-parent",
      scope: "CATEGORY",
      targetId: "cat-root",
      minQty: 1,
      computeType: "PERCENT_DISCOUNT",
      discountBps: 1500,
      surchargeCents: 0,
    },
    {
      id: "r-cat-child",
      scope: "CATEGORY",
      targetId: "cat-tacos",
      minQty: 1,
      computeType: "FORMULA",
      discountBps: 2000,
      surchargeCents: 200,
      roundingCents: 100,
    },
    {
      id: "r-item",
      scope: "ITEM",
      targetId: "item-pastor",
      minQty: 3,
      computeType: "FIXED",
      fixedPriceCents: 2000,
      surchargeCents: 0,
    },
    {
      id: "r-variant",
      scope: "VARIANT",
      targetId: "var-grande",
      minQty: 1,
      startsAt: new Date("2026-10-14T17:00:00Z"),
      endsAt: new Date("2026-10-14T19:00:00Z"),
      computeType: "FIXED",
      fixedPriceCents: 4500,
      surchargeCents: 0,
    },
  ];

  it("resolves VARIANT > ITEM > CATEGORY (closest ancestor) > ALL", () => {
    const categoryParentMap = { "cat-tacos": "cat-root" };

    expect(
      resolvePricelistPrice({
        pricelistActive: true,
        rules,
        menuItemId: "item-pastor",
        variantId: "var-grande",
        categoryIds: ["cat-tacos"],
        categoryParentMap,
        basePriceCents: 5000,
        qty: 5,
        now,
      })
    ).toEqual({
      unitPriceCents: 4500,
      matchedRuleId: "r-variant",
      matchedScope: "VARIANT",
    });

    expect(
      resolvePricelistPrice({
        pricelistActive: true,
        rules,
        menuItemId: "item-pastor",
        variantId: "var-grande",
        categoryIds: ["cat-tacos"],
        categoryParentMap,
        basePriceCents: 5000,
        qty: 3,
        now: new Date("2026-10-14T20:00:00Z"),
      })
    ).toEqual({
      unitPriceCents: 2000,
      matchedRuleId: "r-item",
      matchedScope: "ITEM",
    });

    expect(
      resolvePricelistPrice({
        pricelistActive: true,
        rules,
        menuItemId: "item-pastor",
        categoryIds: ["cat-tacos"],
        categoryParentMap,
        basePriceCents: 5000,
        qty: 1,
        now,
      })
    ).toEqual({
      unitPriceCents: 4200,
      matchedRuleId: "r-cat-child",
      matchedScope: "CATEGORY",
    });

    expect(
      resolvePricelistPrice({
        pricelistActive: true,
        rules,
        menuItemId: "item-other",
        categoryIds: ["cat-other"],
        categoryParentMap,
        basePriceCents: 5000,
        qty: 1,
        now,
      })
    ).toEqual({
      unitPriceCents: 4500,
      matchedRuleId: "r-all",
      matchedScope: "ALL",
    });

    expect(
      resolvePricelistPrice({
        pricelistActive: false,
        rules,
        menuItemId: "item-pastor",
        categoryIds: ["cat-tacos"],
        basePriceCents: 5000,
      }).unitPriceCents
    ).toBe(5000);
  });

  it("applies preset override precedence over customer and terminal config", () => {
    expect(
      resolveOrderPricingContext({
        configPricelistId: "pl-std",
        configFiscalPositionId: "fp-std",
        customerPricelistId: "pl-vip",
        customerFiscalPositionId: "fp-vip",
        presetPricelistId: "pl-delivery",
        presetFiscalPositionId: null,
      })
    ).toEqual({
      pricelistId: "pl-delivery",
      fiscalPositionId: "fp-vip",
    });
  });
});
