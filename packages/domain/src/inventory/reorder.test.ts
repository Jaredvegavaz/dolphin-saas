import { describe, expect, it } from "vitest";
import {
  ReorderValidationError,
  computeReorderSuggestions,
  evaluateItemReorder,
  type ReorderRuleItemInput,
} from "./reorder";
import type { UomDefinition } from "./uom";

const GRAM: UomDefinition = {
  id: "g",
  categoryId: "weight",
  absoluteFactor: 1,
};

const KG: UomDefinition = {
  id: "kg",
  categoryId: "weight",
  absoluteFactor: 1000,
};

const BOX: UomDefinition = {
  id: "caja",
  categoryId: "pack",
  absoluteFactor: 1,
  isConvertible: false,
};

describe("inventory/reorder", () => {
  it("computes forecasted availability, lookback daily demand, arrival projection, pack ceiling, MOQ floor, and cost", () => {
    // Stock in g, purchase in caja (10,000 g = 10 kg), MOQ = 3 cajas
    // onHand = 20_000, incoming = 5_000, outgoing = 3_000 -> forecasted = 22_000 g
    // lookbackConsumption = 56_000 g / 14 days -> dailyDemand = 4_000 g/day
    // leadDays = 3 -> arrivalProjection = 22_000 - 12_000 = 10_000 g
    // minQty = 12_000 g (LEAD_RISK since forecasted 22k >= 12k, arrival 10k < 12k)
    // maxQty = 22_500 g -> shortage = 22_500 - 10_000 = 12_500 g = 1.25 cajas -> ceil 2 cajas -> MOQ 3 cajas = 30_000 g
    const suggestion = evaluateItemReorder({
      itemId: "aguacate",
      itemName: "Aguacate",
      stockUom: GRAM,
      aliases: [{ uom: BOX, customToStock: 10_000 }],
      onHandQty: 20_000,
      incomingQty: 5_000,
      outgoingQty: 3_000,
      minQty: 12_000,
      maxQty: 22_500,
      leadDays: 3,
      lookbackConsumptionQty: 56_000,
      lookbackDays: 14,
      purchaseUom: BOX,
      packMultiple: 1,
      moqQty: 3,
      purchaseUnitCostCents: 65_000, // $650/caja
    });

    expect(suggestion).not.toBeNull();
    expect(suggestion!.urgency).toBe("LEAD_RISK");
    expect(suggestion!.forecastedAvailability.toString()).toBe("22000");
    expect(suggestion!.dailyDemandQty.toString()).toBe("4000");
    expect(suggestion!.arrivalProjection.toString()).toBe("10000");
    expect(suggestion!.rawShortageStockQty.toString()).toBe("12500");
    expect(suggestion!.suggestedPurchaseQty.toString()).toBe("3");
    expect(suggestion!.suggestedStockQty.toString()).toBe("30000");
    expect(suggestion!.estimatedCostCents).toBe(195_000);
    expect(suggestion!.daysOfStockRemaining?.toString()).toBe("5.5");
  });

  it("applies packMultiple ceiling in purchaseUom and falls back to AVCO sub-cent pricing", () => {
    // Need 12.5 kg in 5 kg packs -> ceil to 15 kg
    const res = evaluateItemReorder({
      itemId: "harina",
      stockUom: GRAM,
      onHandQty: 2_500,
      minQty: 5_000,
      maxQty: 15_000,
      purchaseUom: KG,
      packMultiple: 5,
      avgUnitCostCents: 2,
      avgCostSubCents: 5000, // 2.5 cents/g -> $25/kg
    });

    expect(res).not.toBeNull();
    expect(res!.urgency).toBe("BELOW_MIN");
    expect(res!.suggestedPurchaseQty.toString()).toBe("15");
    expect(res!.suggestedStockQty.toString()).toBe("15000");
    expect(res!.estimatedCostCents).toBe(37_500);
  });

  it("skips healthy items covered by incoming POs and sorts urgencies STOCKOUT -> BELOW_MIN -> LEAD_RISK", () => {
    const items: ReorderRuleItemInput[] = [
      {
        itemId: "healthy-incoming",
        stockUom: KG,
        onHandQty: 0,
        incomingQty: 25,
        minQty: 10,
        maxQty: 30,
        dailyDemandQty: 1,
        leadDays: 2,
      },
      {
        itemId: "lead-risk",
        stockUom: KG,
        onHandQty: 15,
        minQty: 10,
        maxQty: 30,
        dailyDemandQty: 3,
        leadDays: 3,
        purchaseUnitCostCents: 1000,
      },
      {
        itemId: "below-min",
        stockUom: KG,
        onHandQty: 7,
        minQty: 10,
        maxQty: 20,
        purchaseUnitCostCents: 500,
      },
      {
        itemId: "stockout-neg",
        stockUom: KG,
        onHandQty: -2,
        minQty: 5,
        maxQty: 15,
        purchaseUnitCostCents: 1000,
      },
    ];

    const summary = computeReorderSuggestions(items);
    expect(summary.evaluatedCount).toBe(4);
    expect(summary.suggestions.map((s) => s.itemId)).toEqual([
      "stockout-neg",
      "below-min",
      "lead-risk",
    ]);
    expect(summary.countsByUrgency).toEqual({
      STOCKOUT: 1,
      BELOW_MIN: 1,
      LEAD_RISK: 1,
    });
    // stockout-neg: 17 * 1000 = 17000; below-min: 13 * 500 = 6500; lead-risk: 24 * 1000 = 24000
    expect(summary.totalEstimatedCostCents).toBe(47_500);
  });

  it("handles zero rules and validates invalid inputs", () => {
    expect(
      evaluateItemReorder({
        itemId: "inactive",
        stockUom: KG,
        onHandQty: 0,
        minQty: 0,
        maxQty: 0,
      })
    ).toBeNull();

    const negZeroRule = evaluateItemReorder({
      itemId: "neg-zero-rule",
      stockUom: KG,
      onHandQty: -3,
      minQty: 0,
      maxQty: 0,
    });
    expect(negZeroRule?.urgency).toBe("STOCKOUT");
    expect(negZeroRule?.suggestedPurchaseQty.toString()).toBe("3");

    expect(() =>
      evaluateItemReorder({
        itemId: "bad-minmax",
        stockUom: KG,
        onHandQty: 5,
        minQty: 10,
        maxQty: 5,
      })
    ).toThrow(ReorderValidationError);

    expect(() =>
      evaluateItemReorder({
        itemId: "bad-lookback",
        stockUom: KG,
        onHandQty: 5,
        minQty: 10,
        lookbackConsumptionQty: 10,
        lookbackDays: 0,
      })
    ).toThrow(ReorderValidationError);
  });
});
