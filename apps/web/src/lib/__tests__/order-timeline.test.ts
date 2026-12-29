import { describe, expect, it } from "vitest";
import { resolveDishEventEmployee } from "../dish-events";
import { buildOrderTimeline, type TimelineDishEvent } from "../order-timeline";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 27, 20, minute));

function dish(input: Partial<TimelineDishEvent> & Pick<TimelineDishEvent, "type" | "at">) {
  return {
    qty: 1,
    dish: "Tacos",
    employeeName: null,
    recordedByName: null,
    stationName: null,
    ...input,
  };
}

const base = {
  openedAt: at(5),
  openedByName: "Ana",
  source: "POS" as const,
  isRefund: false,
  splitFromOrderNumber: null,
  dishEvents: [],
  payments: [],
  notes: [],
  adjustments: [],
};

describe("buildOrderTimeline", () => {
  it("tells who opened, sent, cooked, carried and charged, in order", () => {
    const steps = buildOrderTimeline({
      ...base,
      dishEvents: [
        dish({ type: "SENT", at: at(9), employeeName: "Ana", qty: 2 }),
        dish({ type: "SENT", at: at(9), employeeName: "Ana", dish: "Agua" }),
        dish({ type: "READY", at: at(21), employeeName: "Luis", qty: 2 }),
        dish({ type: "DELIVERED", at: at(23), employeeName: "Beto", qty: 2 }),
      ],
      payments: [
        { at: at(50), amountCents: 35_000, tipCents: 0, methodName: "Efectivo", employeeName: "Caro" },
      ],
    });
    expect(steps.map((step) => step.title)).toEqual([
      "Ana abrió la cuenta",
      "Ana mandó el pedido a cocina",
      "Luis terminó",
      "Beto llevó los platillos",
      "Caro cobró $350.00",
    ]);
    expect(steps[1]?.detail).toBe("2× Tacos, 1× Agua");
  });

  it("credits the kitchen, never a person, when nobody said who cooked", () => {
    const [, ready, delivered] = buildOrderTimeline({
      ...base,
      dishEvents: [
        dish({ type: "READY", at: at(20), stationName: "Cocina fría", recordedByName: "Luis" }),
        dish({ type: "DELIVERED", at: at(22), recordedByName: "Luis" }),
      ],
    });
    expect(ready).toMatchObject({ title: "Quedó listo en Cocina fría", detail: "1× Tacos" });
    expect(delivered).toMatchObject({ title: "Se entregó", detail: "1× Tacos · Lo marcó Luis" });
  });
});

describe("resolveDishEventEmployee", () => {
  const people = { authorEmployeeId: "pin", doneByEmployeeId: "cook" };

  it("keeps the cook only in kitchens that work with names", () => {
    expect(resolveDishEventEmployee("READY", { ...people, workMode: "TEAM_NAMED" })).toBe("cook");
    expect(resolveDishEventEmployee("READY", { ...people, workMode: "TEAM" })).toBeNull();
  });

  it("does not take the open PIN as the cook when no name was tapped", () => {
    expect(
      resolveDishEventEmployee("READY", {
        authorEmployeeId: "pin",
        doneByEmployeeId: null,
        workMode: "TEAM_NAMED",
      }),
    ).toBeNull();
  });
});
