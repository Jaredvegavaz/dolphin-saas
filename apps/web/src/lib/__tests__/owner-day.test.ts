import { describe, expect, it } from "vitest";
import { getAxisTop } from "@/components/owner-day/HourlySalesChart";
import { formatDay, formatHourRange } from "@/components/owner-day/format";
import { buildOwnerDayReport, getWeekday, type HourlySalesRow } from "../owner-day";

const DAY = "2026-12-25";
const row = (extra: Partial<HourlySalesRow> = {}): HourlySalesRow => ({
  locationId: "a",
  day: DAY,
  hour: 14,
  isBeforeNow: true,
  orders: 1,
  salesCents: 11_600,
  refundsCents: 0,
  tipsCents: 0,
  netExclCents: 10_000,
  ...extra,
});
const build = (rows: HourlySalesRow[], extra = {}) =>
  buildOwnerDayReport({
    day: DAY,
    isRunning: true,
    branches: [
      { id: "a", name: "Centro" },
      { id: "b", name: "Norte" },
    ],
    selectedBranchId: null,
    rows,
    costs: [],
    ...extra,
  });

describe("buildOwnerDayReport", () => {
  const lastWeek = [
    row({ day: "2026-12-18", salesCents: 10_000 }),
    row({ day: "2026-12-18", hour: 20, isBeforeNow: false, salesCents: 50_000 }),
  ];

  it("compares a running day only up to this hour, and a closed one in full", () => {
    const running = build([row(), ...lastWeek]);
    expect(running.lastWeek).toEqual({ salesCents: 10_000, changePct: 16 });
    expect(running.lastWeekFullDayCents).toBe(60_000);
    const closed = build([row(), ...lastWeek], { isRunning: false });
    expect(closed.lastWeek).toEqual({ salesCents: 60_000, changePct: -81 });
  });

  it("has nothing to compare when last week had no sales", () => {
    expect(build([row()]).lastWeek.changePct).toBeNull();
  });

  it("leaves refunds out of the sales but not out of the average ticket", () => {
    const { totals } = build([
      row({ orders: 2, salesCents: 40_000 }),
      row({ hour: 15, orders: 0, salesCents: 0, refundsCents: 5_000, netExclCents: -4_310 }),
    ]);
    expect(totals).toMatchObject({
      salesCents: 35_000,
      refundsCents: 5_000,
      averageTicketCents: 20_000,
    });
  });

  it("puts the best branch first and filters everything else by the chosen one", () => {
    const rows = [row(), row({ locationId: "b", salesCents: 30_000 })];
    const costs = [
      { locationId: "a", costCents: 4_000, dishesWithoutCost: [] },
      { locationId: "b", costCents: 1_000, dishesWithoutCost: ["Agua"] },
    ];
    const report = build(rows, { costs, selectedBranchId: "a" });
    expect(report.branches.map((branch) => branch.name)).toEqual(["Norte", "Centro"]);
    expect(report.totals).toMatchObject({ salesCents: 11_600, profitCents: 6_000, marginPct: 60 });
    expect(report.dishesWithoutCost).toEqual([]);
    expect(report.branches[0]!.hasMissingCosts).toBe(true);
  });

  it("averages the best hours over the days that sold, without the day itself", () => {
    const report = build([
      row({ salesCents: 999_999 }),
      row({ day: "2026-12-18", salesCents: 10_000 }),
      row({ day: "2026-12-11", salesCents: 30_000 }),
      row({ day: "2026-12-12", hour: 21, salesCents: 15_000 }),
    ]);
    expect(report.busyDays).toBe(3);
    expect(report.busyHours).toEqual([
      { weekday: 4, hour: 14, averageCents: 20_000 },
      { weekday: 5, hour: 21, averageCents: 15_000 },
    ]);
  });

  it("fills the hours without sales in between", () => {
    const { hours } = build([row({ hour: 9 }), row({ hour: 12 })]);
    expect(hours.map((point) => point.hour)).toEqual([9, 10, 11, 12]);
    expect(build([]).hours).toEqual([]);
  });
});

describe("owner day texts", () => {
  it("names days and hours the way people say them", () => {
    expect(getWeekday("2026-12-28")).toBe(0);
    expect(formatDay("2026-12-18")).toBe("viernes 18 de diciembre");
    expect(formatHourRange(14)).toBe("2 a 3 p.m.");
    expect(formatHourRange(11)).toBe("11 a.m. a 12 p.m.");
    expect(formatHourRange(23)).toBe("11 p.m. a 12 a.m.");
  });

  it("rounds the top of the chart to a clean amount", () => {
    expect(getAxisTop(0)).toBe(10_000);
    expect(getAxisTop(123_456)).toBe(200_000);
    expect(getAxisTop(4_100_00)).toBe(5_000_00);
  });
});
