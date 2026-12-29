import { describe, expect, it } from "vitest";
import { computeChangeBps, computeDaySales, computeHourlySales, getZonedHour } from "./day-sales";

const sale = (iso: string, totalCents: number, tipCents = 0) => ({
  soldAt: new Date(iso),
  isRefund: false,
  totalCents,
  tipCents,
});

describe("computeDaySales", () => {
  it("keeps tips out of the sales and takes refunds off", () => {
    const totals = computeDaySales([
      sale("2026-03-10T19:00:00Z", 11_500, 1_500),
      sale("2026-03-10T20:00:00Z", 20_001),
      { soldAt: new Date("2026-03-10T21:00:00Z"), isRefund: true, totalCents: -5_000, tipCents: 0 },
    ]);
    expect(totals).toEqual({
      salesCents: 25_001,
      tipCents: 1_500,
      billsCount: 2,
      averageCents: 15_001,
      refundsCount: 1,
      refundsCents: 5_000,
    });
  });

  it("does not divide by zero before the first bill", () => {
    expect(computeDaySales([]).averageCents).toBe(0);
  });
});

describe("computeHourlySales", () => {
  it("uses the clock of the branch", () => {
    const orders = [
      sale("2026-03-10T19:59:00Z", 10_000),
      sale("2026-03-10T19:01:00Z", 2_000, 500),
      sale("2026-03-11T05:30:00Z", 7_000),
    ];
    const hours = computeHourlySales(orders, "America/Mexico_City");
    expect(hours).toHaveLength(24);
    expect(hours[13]).toBe(11_500);
    expect(hours[23]).toBe(7_000);
    expect(computeHourlySales(orders, "America/Tijuana")[12]).toBe(11_500);
  });

  it("reads midnight as hour zero", () => {
    expect(getZonedHour(new Date("2026-03-10T06:00:00Z"), "America/Mexico_City")).toBe(0);
  });
});

describe("computeChangeBps", () => {
  it("compares with the previous amount", () => {
    expect(computeChangeBps(11_200, 10_000)).toBe(1_200);
    expect(computeChangeBps(7_500, 10_000)).toBe(-2_500);
  });

  it("has nothing to say without a previous amount", () => {
    expect(computeChangeBps(100, 0)).toBeNull();
  });
});
