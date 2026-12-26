import { describe, expect, it } from "vitest";
import { getSalesReportMonth, salesReportSchema } from "../sales-report";

const ok = (from: string, to: string) => salesReportSchema.safeParse({ from, to }).success;

describe("salesReportSchema", () => {
  it("accepts a day, a month and a full quarter", () => {
    expect(ok("2026-12-01", "2026-12-01")).toBe(true);
    expect(ok("2026-12-01", "2026-12-31")).toBe(true);
    expect(ok("2026-07-01", "2026-09-30")).toBe(true);
  });

  it("rejects reversed, impossible and overly long ranges", () => {
    expect(ok("2026-12-02", "2026-12-01")).toBe(false);
    expect(ok("2026-02-30", "2026-03-01")).toBe(false);
    expect(ok("", "2026-03-01")).toBe(false);
    expect(ok("2026-01-01", "2026-12-31")).toBe(false);
  });
});

describe("getSalesReportMonth", () => {
  it("uses the branch's calendar, not UTC", () => {
    const now = new Date("2027-01-01T03:00:00.000Z"); // still Dec 31 in Mexico City
    expect(getSalesReportMonth("current", "America/Mexico_City", now)).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(getSalesReportMonth("previous", "America/Mexico_City", now)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });
});
