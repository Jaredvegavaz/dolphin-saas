import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import {
  CentsSchema,
  BasisPointsSchema,
  toDecimal,
  assertCents,
  assertNonNegativeCents,
  toCentsFromPesos,
  addCents,
  subtractCents,
  sumCents,
  multiplyCentsByQty,
  applyBasisPoints,
  applyDiscountBps,
  splitEquallyCents,
  distributeCents,
  formatCentsToMxn,
  calculateCashChange,
  roundCashAmount,
  applyOrderCashRounding,
  isCashPaymentMultiple,
} from "./index";

describe("money domain module", () => {
  it("validates integer cents and basis points with zod", () => {
    expect(CentsSchema.parse(1500)).toBe(1500);
    expect(() => CentsSchema.parse(15.5)).toThrow();
    expect(BasisPointsSchema.parse(1600)).toBe(1600);
    expect(toDecimal("1.25").plus("0.75").toFixed(2)).toBe("2.00");
  });

  it("rejects non-integer or unsafe cents and negative non-negative assertions", () => {
    expect(() => assertCents(12.34, "test")).toThrow();
    expect(() => assertCents(Number.MAX_SAFE_INTEGER + 1)).toThrow();
    expect(() => assertNonNegativeCents(-1)).toThrow();
    expect(assertCents(-0)).toBe(0);
    expect(Object.is(assertCents(-0), 0)).toBe(true);
  });

  it("converts pesos to centavos using HALF_UP", () => {
    expect(toCentsFromPesos("185.00")).toBe(18500);
    expect(toCentsFromPesos("10.005")).toBe(1001);
    expect(toCentsFromPesos(0)).toBe(0);
  });

  it("performs exact integer cent arithmetic and quantity multiplication", () => {
    expect(addCents(100, 250, -50)).toBe(300);
    expect(subtractCents(500, 125)).toBe(375);
    expect(sumCents([1000, 2500, 300])).toBe(3800);
    expect(multiplyCentsByQty(333, "1.5")).toBe(500);
    expect(multiplyCentsByQty(333, new Decimal("1.5"), Decimal.ROUND_DOWN)).toBe(499);
  });

  it("computes basis-point math and line discounts accurately", () => {
    expect(applyBasisPoints(10000, 1600)).toBe(1600);
    expect(applyBasisPoints(10000, 800)).toBe(800);
    expect(applyBasisPoints(1255, 1000)).toBe(126);
    expect(applyDiscountBps(10000, 1500)).toBe(8500);
    expect(() => applyDiscountBps(10000, -1)).toThrow();
    expect(() => applyDiscountBps(10000, 10001)).toThrow();
  });

  it("splits equally and distributes proportionally with exact sum invariant", () => {
    expect(splitEquallyCents(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEquallyCents(0, 3)).toEqual([0, 0, 0]);
    expect(() => splitEquallyCents(100, 0)).toThrow();

    expect(distributeCents(10000, [8000, 4000, 3000])).toEqual([5333, 2667, 2000]);
    expect(distributeCents(100, [1, 1, 1])).toEqual([33, 33, 34]);
    expect(distributeCents(100, [1, 1, 1], "first")).toEqual([34, 33, 33]);
    expect(distributeCents(100, [0, 0])).toEqual([50, 50]);
    expect(distributeCents(100, [5])).toEqual([100]);
    expect(distributeCents(100, [])).toEqual([]);
    expect(distributeCents(-100, [1, 1, 1])).toEqual([-33, -33, -34]);
    expect(distributeCents(-100, [1, 1, 1], "first")).toEqual([-34, -33, -33]);
    expect(() => distributeCents(100, [-1, 2])).toThrow();
  });

  it("formats MXN currency cleanly including negative and explicit plus signs", () => {
    expect(formatCentsToMxn(18500)).toBe("$185.00");
    expect(formatCentsToMxn(0)).toBe("$0.00");
    expect(formatCentsToMxn(-2000)).toBe("-$20.00");
    expect(formatCentsToMxn(2500, { showPlusSign: true })).toBe("+$25.00");
  });

  it("calculates cash change and rejects insufficient or negative totals", () => {
    expect(calculateCashChange(18500, 20000)).toEqual({ isValid: true, changeCents: 1500 });
    expect(calculateCashChange(18500, 18500)).toEqual({ isValid: true, changeCents: 0 });
    expect(calculateCashChange(18500, 15000).isValid).toBe(false);
    expect(calculateCashChange(-1, 0).isValid).toBe(false);
  });

  it("rounds cash amounts under HALF_UP, UP, and DOWN including negative refunds", () => {
    const halfUp50 = { incrementCents: 50, method: "HALF_UP" as const };
    expect(roundCashAmount(10025, halfUp50)).toEqual({ roundedCents: 10050, roundingDiffCents: 25 });
    expect(roundCashAmount(10024, halfUp50)).toEqual({ roundedCents: 10000, roundingDiffCents: -24 });
    expect(roundCashAmount(-10025, halfUp50)).toEqual({
      roundedCents: -10050,
      roundingDiffCents: -25,
    });

    expect(roundCashAmount(10001, { incrementCents: 50, method: "UP" })).toEqual({
      roundedCents: 10050,
      roundingDiffCents: 49,
    });
    expect(roundCashAmount(10049, { incrementCents: 50, method: "DOWN" })).toEqual({
      roundedCents: 10000,
      roundingDiffCents: -49,
    });
    expect(roundCashAmount(10049, { incrementCents: 1, method: "HALF_UP" })).toEqual({
      roundedCents: 10049,
      roundingDiffCents: 0,
    });
  });

  it("applies onlyRoundCashMethod mixed-tender cash rounding accurately", () => {
    const rule = { incrementCents: 50, method: "HALF_UP" as const };
    // $100.40 bill, $100.00 paid by card -> only $0.40 cash residual rounds to $0.50
    expect(
      applyOrderCashRounding({
        totalCents: 10040,
        nonCashPaidCents: 10000,
        rule,
        onlyRoundCashMethod: true,
      })
    ).toEqual({
      roundedOrderTotalCents: 10050,
      cashDueCents: 50,
      roundingDiffCents: 10,
    });

    // When fully paid by card, zero cash residual -> zero rounding diff
    expect(
      applyOrderCashRounding({
        totalCents: 10040,
        nonCashPaidCents: 10040,
        rule,
        onlyRoundCashMethod: true,
      })
    ).toEqual({
      roundedOrderTotalCents: 10040,
      cashDueCents: 0,
      roundingDiffCents: 0,
    });

    // When onlyRoundCashMethod is false, whole order rounds first
    expect(
      applyOrderCashRounding({
        totalCents: 10040,
        nonCashPaidCents: 10000,
        rule: { incrementCents: 100, method: "DOWN" },
        onlyRoundCashMethod: false,
      })
    ).toEqual({
      roundedOrderTotalCents: 10000,
      cashDueCents: 0,
      roundingDiffCents: -40,
    });

    // No rule
    expect(
      applyOrderCashRounding({
        totalCents: 10040,
        nonCashPaidCents: 5000,
        rule: null,
        onlyRoundCashMethod: true,
      })
    ).toEqual({
      roundedOrderTotalCents: 10040,
      cashDueCents: 5040,
      roundingDiffCents: 0,
    });
  });

  it("validates cash tender multiples", () => {
    expect(isCashPaymentMultiple(150, { incrementCents: 50, method: "HALF_UP" })).toBe(true);
    expect(isCashPaymentMultiple(125, { incrementCents: 50, method: "HALF_UP" })).toBe(false);
    expect(isCashPaymentMultiple(125, null)).toBe(true);
  });
});
