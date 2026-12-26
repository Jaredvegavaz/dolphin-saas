import { describe, expect, it } from "vitest";
import { selectCooksOnDuty } from "../cooks-on-duty";
import { planDishAssignments, type AssignableCook } from "../dish-assignment";

const cook = (employeeId: string, extra: Partial<AssignableCook> = {}): AssignableCook => ({
  employeeId,
  pendingMinutes: 0,
  hasThisOrder: false,
  lastDishAt: null,
  ...extra,
});
const dish = (id: string, minutes = 8) => ({ id, minutes });

describe("planDishAssignments", () => {
  it("gives the dish to whoever has the least pending minutes, not the fewest dishes", () => {
    const plan = planDishAssignments(
      [cook("ana", { pendingMinutes: 25 }), cook("beto", { pendingMinutes: 16 })],
      [dish("taco")],
    );
    expect(plan.get("taco")).toBe("beto");
  });

  it("keeps a normal table together and shares out a big one", () => {
    const cooks = [cook("ana"), cook("beto")];
    const small = planDishAssignments(cooks, [dish("a"), dish("b"), dish("c")]);
    expect(new Set(small.values()).size).toBe(1);
    const big = planDishAssignments(cooks, ["a", "b", "c", "d", "e", "f"].map((id) => dish(id)));
    expect(new Set(big.values()).size).toBe(2);
  });

  it("gives a second round to the cook of that table", () => {
    const plan = planDishAssignments(
      [cook("ana", { pendingMinutes: 10, hasThisOrder: true }), cook("beto")],
      [dish("taco")],
    );
    expect(plan.get("taco")).toBe("ana");
  });

  it("with the same work, picks whoever has waited longest", () => {
    const plan = planDishAssignments(
      [cook("ana", { lastDishAt: new Date(2_000) }), cook("beto", { lastDishAt: new Date(1_000) })],
      [dish("taco")],
    );
    expect(plan.get("taco")).toBe("beto");
  });

  it("leaves the dishes free when there is nobody", () => {
    expect(planDishAssignments([], [dish("taco")]).size).toBe(0);
  });
});

describe("selectCooksOnDuty", () => {
  const now = new Date("2026-12-26T18:00:00Z");
  const shift = (from: number, to: number, kitchenStationId: string | null = "hot") => ({
    startsAt: new Date(now.getTime() + from * 3_600_000),
    endsAt: new Date(now.getTime() + to * 3_600_000),
    kitchenStationId,
  });
  const person = (id: string, hasClockedIn: boolean, shifts = [shift(-2, 4)]) => ({
    id,
    hasClockedIn,
    shifts,
  });

  it("counts only whoever clocked in once somebody did", () => {
    const people = [person("ana", true), person("beto", false)];
    expect(selectCooksOnDuty(people, "hot", now)).toEqual(["ana"]);
  });

  it("goes by the hours of the shift where nobody uses the clock", () => {
    const people = [person("ana", false), person("beto", false, [shift(2, 8)])];
    expect(selectCooksOnDuty(people, "hot", now)).toEqual(["ana"]);
  });

  it("ignores people of other kitchens", () => {
    const people = [person("ana", true, [shift(-2, 4, "cold")]), person("beto", false)];
    expect(selectCooksOnDuty(people, "hot", now)).toEqual(["beto"]);
  });
});
