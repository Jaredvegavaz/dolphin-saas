import { describe, expect, it } from "vitest";
import {
  AvcoError,
  applyAvcoIncoming,
  computeAvcoLineCost,
  getAvcoUnitCostExactCents,
} from "./avco";

describe("inventory/avco", () => {
  it("retains 10,000 sub-cent remainder so small stock units (g/ml) never truncate to 0", () => {
    // 1000 g cilantro received for $8.50 (850 cents) -> 0.85 cents/g -> 0 cents + 8500 subCents
    const first = applyAvcoIncoming({
      priorQty: 0,
      priorAvgUnitCostCents: 0,
      incomingQty: 1000,
      incomingTotalCostCents: 850,
    });

    expect(first.wasReset).toBe(true);
    expect(first.newQty.toString()).toBe("1000");
    expect(first.avgUnitCostCents).toBe(0);
    expect(first.avgCostSubCents).toBe(8500);
    expect(first.exactUnitCostCents.toString()).toBe("0.85");
    expect(first.inventoryValuationCents).toBe(850);

    // Very low-cost spice: 1000 g for 10 cents -> 0.01 cents/g -> 100 subCents
    const spice = applyAvcoIncoming({
      priorQty: 0,
      priorAvgUnitCostCents: 0,
      incomingQty: 1000,
      incomingTotalCostCents: 10,
    });
    expect(spice.avgUnitCostCents).toBe(0);
    expect(spice.avgCostSubCents).toBe(100);
    expect(
      computeAvcoLineCost(500, spice.avgUnitCostCents, spice.avgCostSubCents)
        .totalCostCents
    ).toBe(5);
  });

  it("computes weighted average across multiple incoming receipts", () => {
    // 600 g remaining at 0.85 cents/g, then 1000 g received for 950 cents (0.95 cents/g)
    // Total = (510 + 950) / 1600 = 1460 / 1600 = 0.9125 cents/g (9125 subCents)
    const next = applyAvcoIncoming({
      priorQty: 600,
      priorAvgUnitCostCents: 0,
      priorAvgCostSubCents: 8500,
      incomingQty: 1000,
      incomingTotalCostCents: 950,
    });

    expect(next.wasReset).toBe(false);
    expect(next.deficitClearedQty.toString()).toBe("0");
    expect(next.newQty.toString()).toBe("1600");
    expect(next.avgUnitCostCents).toBe(0);
    expect(next.avgCostSubCents).toBe(9125);
    expect(next.inventoryValuationCents).toBe(1460);
    expect(
      getAvcoUnitCostExactCents(
        next.avgUnitCostCents,
        next.avgCostSubCents
      ).toString()
    ).toBe("0.9125");
  });

  it("rounds repeating sub-cents cleanly to [0, 9999] without overflow", () => {
    // 3 units for 1000 cents -> 333.3333... cents/unit
    const res = applyAvcoIncoming({
      priorQty: 0,
      priorAvgUnitCostCents: 0,
      incomingQty: 3,
      incomingTotalCostCents: 1000,
    });
    expect(res.avgUnitCostCents).toBe(333);
    expect(res.avgCostSubCents).toBe(3333);
    expect(res.inventoryValuationCents).toBe(1000);

    // 30000 units for 2999999 cents -> 99.9999666... cents -> rounds to 100 cents, 0 subCents
    const carry = applyAvcoIncoming({
      priorQty: 0,
      priorAvgUnitCostCents: 0,
      incomingQty: 30000,
      incomingTotalCostCents: 2999999,
    });
    expect(carry.avgUnitCostCents).toBe(100);
    expect(carry.avgCostSubCents).toBe(0);
  });

  it("resets AVCO cleanly when prior stock is negative (full and partial deficit clearance)", () => {
    const fullClear = applyAvcoIncoming({
      priorQty: -5,
      priorAvgUnitCostCents: 1000,
      priorAvgCostSubCents: 5000,
      incomingQty: 10,
      incomingTotalCostCents: 12000,
    });

    expect(fullClear.wasReset).toBe(true);
    expect(fullClear.deficitClearedQty.toString()).toBe("5");
    expect(fullClear.newQty.toString()).toBe("5");
    expect(fullClear.avgUnitCostCents).toBe(1200);
    expect(fullClear.avgCostSubCents).toBe(0);
    expect(fullClear.inventoryValuationCents).toBe(6000);

    const partialClear = applyAvcoIncoming({
      priorQty: -10,
      priorAvgUnitCostCents: 1000,
      incomingQty: 4,
      incomingUnitCostCents: 1250,
      incomingUnitCostSubCents: 5000,
    });

    expect(partialClear.wasReset).toBe(true);
    expect(partialClear.deficitClearedQty.toString()).toBe("4");
    expect(partialClear.newQty.toString()).toBe("-6");
    expect(partialClear.avgUnitCostCents).toBe(1250);
    expect(partialClear.avgCostSubCents).toBe(5000);
    expect(partialClear.inventoryValuationCents).toBe(0);
  });

  it("rejects invalid quantities, cost specifications, and out-of-range sub-cents", () => {
    expect(() =>
      applyAvcoIncoming({
        priorQty: 5,
        priorAvgUnitCostCents: 100,
        incomingQty: 0,
        incomingTotalCostCents: 100,
      })
    ).toThrow(AvcoError);

    expect(() =>
      applyAvcoIncoming({
        priorQty: 5,
        priorAvgUnitCostCents: 100,
        incomingQty: 5,
      })
    ).toThrow(AvcoError);

    expect(() =>
      applyAvcoIncoming({
        priorQty: 5,
        priorAvgUnitCostCents: 100,
        incomingQty: 5,
        incomingTotalCostCents: 500,
        incomingUnitCostCents: 100,
      })
    ).toThrow(AvcoError);

    expect(() =>
      applyAvcoIncoming({
        priorQty: 5,
        priorAvgUnitCostCents: 100,
        priorAvgCostSubCents: 10000,
        incomingQty: 5,
        incomingTotalCostCents: 500,
      })
    ).toThrow(AvcoError);
  });
});
