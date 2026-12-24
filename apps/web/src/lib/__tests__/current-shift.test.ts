import { describe, expect, it } from "vitest";
import { pickCurrentShift } from "../current-shift";

const at = (time: string) => new Date(`2026-12-24T${time}:00Z`);
const shift = (id: string, start: string, end: string) => ({
  id,
  startsAt: at(start),
  endsAt: at(end),
});

describe("pickCurrentShift", () => {
  const morning = shift("morning", "08:00", "16:00");
  const evening = shift("evening", "15:30", "23:30");

  it("uses the running shift, and the newer one while they overlap", () => {
    expect(pickCurrentShift([morning, evening], at("10:00"))?.id).toBe("morning");
    expect(pickCurrentShift([morning, evening], at("15:45"))?.id).toBe("evening");
  });

  it("covers early arrivals and late closings, but not another day's shift", () => {
    expect(pickCurrentShift([morning], at("07:10"))?.id).toBe("morning");
    expect(pickCurrentShift([morning], at("18:00"))?.id).toBe("morning");
    expect(pickCurrentShift([morning], at("21:00"))).toBeNull();
    expect(pickCurrentShift([], at("10:00"))).toBeNull();
  });
});
