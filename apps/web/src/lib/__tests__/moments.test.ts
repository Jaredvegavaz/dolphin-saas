import { describe, expect, it } from "vitest";
import { nextTimeOnClock } from "../moments";

const MEXICO = "America/Mexico_City";

describe("nextTimeOnClock", () => {
  it("reads the time on the clock of the branch, not on the one of the device", () => {
    // 9:30 a.m. in Mexico City, 7:30 a.m. in Tijuana.
    const checkIn = "2026-12-10T15:30:20.000Z";
    expect(nextTimeOnClock(checkIn, "18:00", MEXICO)?.toISOString()).toBe("2026-12-11T00:00:00.000Z");
    expect(nextTimeOnClock(checkIn, "18:00", "America/Tijuana")?.toISOString()).toBe(
      "2026-12-11T02:00:00.000Z",
    );
  });

  it("goes to the next day for shifts that end after midnight", () => {
    const checkIn = "2026-12-11T00:00:00.000Z"; // 6:00 p.m.
    expect(nextTimeOnClock(checkIn, "01:15", MEXICO)?.toISOString()).toBe("2026-12-11T07:15:00.000Z");
  });

  it("returns nothing when the time is not complete", () => {
    expect(nextTimeOnClock("2026-12-11T00:00:00.000Z", "", MEXICO)).toBeNull();
    expect(nextTimeOnClock("2026-12-11T00:00:00.000Z", "25:00", MEXICO)).toBeNull();
  });
});
