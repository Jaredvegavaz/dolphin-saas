import { describe, expect, it } from "vitest";
import { buildHourRange, niceCeiling } from "@/components/dashboard/sales-chart-scale";

const day = (sales: Record<number, number>) =>
  Array.from({ length: 24 }, (_, hour) => sales[hour] ?? 0);

describe("hours of the sales chart", () => {
  it("covers both days and the current hour", () => {
    expect(buildHourRange(day({ 13: 100 }), day({ 9: 100, 21: 100 }), 14)).toEqual([
      9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
    ]);
  });

  it("never leaves the day when it has to pad", () => {
    expect(buildHourRange(day({}), null, 1)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(buildHourRange(day({}), null, 23)).toEqual([18, 19, 20, 21, 22, 23]);
  });
});

describe("top of the axis", () => {
  it("rounds up to an easy amount", () => {
    expect(niceCeiling(0)).toBe(10_000);
    expect(niceCeiling(123_456)).toBe(200_000);
    expect(niceCeiling(200_000)).toBe(200_000);
    expect(niceCeiling(990_000)).toBe(1_000_000);
  });
});
