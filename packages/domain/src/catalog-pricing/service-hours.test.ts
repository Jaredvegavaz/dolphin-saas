import { describe, expect, it } from "vitest";
import {
  formatServiceHour,
  getLocalHourFloat,
  isWithinServiceHours,
} from "./service-hours";

describe("isWithinServiceHours", () => {
  it("sells all day when the window is 0 to 24", () => {
    expect(isWithinServiceHours(0, 24, 3)).toBe(true);
    expect(isWithinServiceHours(0, 24, 23.99)).toBe(true);
  });

  it("sells only inside a morning window", () => {
    expect(isWithinServiceHours(7, 12, 6.99)).toBe(false);
    expect(isWithinServiceHours(7, 12, 7)).toBe(true);
    expect(isWithinServiceHours(7, 12, 11.5)).toBe(true);
    expect(isWithinServiceHours(7, 12, 12)).toBe(false);
  });
});

describe("getLocalHourFloat", () => {
  it("reads the wall-clock hour in the given timezone", () => {
    // Mexico City dropped DST in 2023, so it is UTC-6 all year: 18:30Z = 12:30.
    const at = new Date("2026-06-01T18:30:00Z");
    expect(getLocalHourFloat("America/Mexico_City", at)).toBeCloseTo(12.5, 5);
  });

  it("gives a different hour for a border timezone", () => {
    // Same instant is 11:30 in Tijuana (UTC-7 in June).
    const at = new Date("2026-06-01T18:30:00Z");
    expect(getLocalHourFloat("America/Tijuana", at)).toBeCloseTo(11.5, 5);
  });
});

describe("formatServiceHour", () => {
  it("formats whole and half hours", () => {
    expect(formatServiceHour(7)).toBe("07:00");
    expect(formatServiceHour(7.5)).toBe("07:30");
    expect(formatServiceHour(24)).toBe("00:00");
  });
});
