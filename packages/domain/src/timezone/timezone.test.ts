import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  getTimezoneOffsetMs,
  getZonedDateRange,
  getTodayDateString,
  formatDateInTimezone,
  getDailyOrderNumberDateRange,
  calculateNextOrderNumber,
} from "./index";

describe("timezone domain module", () => {
  it("defaults to America/Mexico_City", () => {
    expect(DEFAULT_TIMEZONE).toBe("America/Mexico_City");
  });

  it("computes UTC offset in ms for Mexico City and Cancun", () => {
    const sample = new Date("2026-10-14T12:00:00.000Z");
    expect(getTimezoneOffsetMs(sample, "America/Mexico_City")).toBe(-6 * 3600 * 1000);
    expect(getTimezoneOffsetMs(sample, "America/Cancun")).toBe(-5 * 3600 * 1000);
  });

  it("computes UTC bounds for a local Mexico City day and captures late-evening orders", () => {
    const { start, end } = getZonedDateRange("2026-10-14", "America/Mexico_City");
    expect(start.toISOString()).toBe("2026-10-14T06:00:00.000Z");
    expect(end.toISOString()).toBe("2026-10-15T05:59:59.999Z");

    const lateNight = new Date("2026-10-15T05:30:00.000Z"); // 23:30 local
    expect(lateNight.getTime()).toBeGreaterThanOrEqual(start.getTime());
    expect(lateNight.getTime()).toBeLessThanOrEqual(end.getTime());

    const prevDayLastSecond = new Date("2026-10-14T05:59:59.000Z");
    expect(prevDayLastSecond.getTime()).toBeLessThan(start.getTime());
  });

  it("handles DST transitions in Tijuana (UTC-8 winter / UTC-7 summer)", () => {
    const winter = getZonedDateRange("2026-01-15", "America/Tijuana");
    expect(winter.start.toISOString()).toBe("2026-01-15T08:00:00.000Z");

    const summer = getZonedDateRange("2026-07-15", "America/Tijuana");
    expect(summer.start.toISOString()).toBe("2026-07-15T07:00:00.000Z");
  });

  it("rejects malformed or impossible calendar dates", () => {
    expect(() => getZonedDateRange("2026/10/14")).toThrow();
    expect(() => getZonedDateRange("2026-02-30")).toThrow();
    expect(() => getZonedDateRange("2026-13-01")).toThrow();
  });

  it("formats local YYYY-MM-DD and localized es-MX strings", () => {
    const utcNight = new Date("2026-10-15T02:00:00.000Z"); // 20:00 Oct 14 CDMX
    expect(getTodayDateString("America/Mexico_City", utcNight)).toBe("2026-10-14");

    const formatted = formatDateInTimezone("2026-10-15T01:30:00.000Z", "America/Mexico_City", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    expect(formatted).toBe("19:30");
  });

  it("preserves overnight shift opening timestamp for daily order folio window", () => {
    const nowDay = new Date("2026-10-17T20:00:00.000Z");
    const sameDayShift = new Date("2026-10-17T18:00:00.000Z");
    expect(
      getDailyOrderNumberDateRange("America/Mexico_City", sameDayShift, nowDay).start.toISOString()
    ).toBe("2026-10-17T06:00:00.000Z");
    expect(
      getDailyOrderNumberDateRange("America/Mexico_City", null, nowDay).start.toISOString()
    ).toBe("2026-10-17T06:00:00.000Z");

    // 01:00 AM local Oct 17 (07:00Z), shift opened 20:00 local Oct 16 (02:00Z Oct 17)
    const afterMidnight = new Date("2026-10-17T07:00:00.000Z");
    const overnightShift = new Date("2026-10-17T02:00:00.000Z");
    const overnightRange = getDailyOrderNumberDateRange(
      "America/Mexico_City",
      overnightShift,
      afterMidnight
    );
    expect(overnightRange.start.toISOString()).toBe("2026-10-17T02:00:00.000Z");
    expect(overnightRange.end.toISOString()).toBe("2026-10-18T05:59:59.999Z");
  });

  it("increments consecutive daily order numbers cleanly", () => {
    expect(calculateNextOrderNumber(null)).toBe(1);
    expect(calculateNextOrderNumber(undefined)).toBe(1);
    expect(calculateNextOrderNumber(-3)).toBe(1);
    expect(calculateNextOrderNumber(0)).toBe(1);
    expect(calculateNextOrderNumber(41)).toBe(42);
  });
});
