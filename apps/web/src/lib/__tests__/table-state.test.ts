import { describe, expect, it } from "vitest";
import { describeTableState, shortTableName } from "@/components/meseros/table-state";
import type { WaiterTableDto } from "@/components/meseros/types";
import { describeElapsed } from "@/lib/elapsed";

const table = (changes: Partial<WaiterTableDto>): WaiterTableDto => ({
  id: "t1",
  floorId: "f1",
  name: "Mesa 1",
  tableNumber: 1,
  seats: 4,
  parentTableId: null,
  parentTableName: null,
  status: "OCCUPIED",
  mergedChildCount: 0,
  activeOrderId: "o1",
  activeOrderNumber: "1",
  guestCount: 2,
  activeTotalCents: 10_000,
  billRequested: false,
  openedAtIso: null,
  kdsStatus: "IN_PREP",
  readyItemsCount: 0,
  readyAtIso: null,
  hasReadyItems: false,
  hasAllergy: false,
  unsentDeltaCount: 0,
  waiterName: null,
  ...changes,
});

describe("state of a table", () => {
  it("puts food waiting at the pass before everything else", () => {
    const state = describeTableState(table({ hasReadyItems: true, status: "BILL_REQUESTED" }));
    expect(state).toEqual({ label: "Lista para recoger", tone: "ready" });
  });

  it("warns about dishes the kitchen does not know about", () => {
    expect(describeTableState(table({ unsentDeltaCount: 1 })).tone).toBe("warning");
  });

  it("tells cooking from eating", () => {
    expect(describeTableState(table({})).label).toBe("En cocina");
    expect(describeTableState(table({ kdsStatus: "DELIVERED" })).label).toBe("Comiendo");
    expect(describeTableState(table({ status: "FREE", activeOrderId: null })).label).toBe("Libre");
  });
});

describe("names and times", () => {
  it("shortens only the tables called Mesa", () => {
    expect(shortTableName("Mesa 12")).toBe("12");
    expect(shortTableName("Barra 2")).toBe("Barra 2");
    expect(shortTableName("Mesa")).toBe("Mesa");
  });

  it("reads elapsed time the way people say it", () => {
    const now = Date.parse("2026-12-09T12:00:00Z");
    expect(describeElapsed("2026-12-09T11:48:00Z", now)).toBe("12 min");
    expect(describeElapsed("2026-12-09T10:50:00Z", now)).toBe("1 h 10");
    expect(describeElapsed("2026-12-09T10:55:00Z", now)).toBe("1 h 05");
    expect(describeElapsed("2026-12-09T10:00:00Z", now)).toBe("2 h");
    expect(describeElapsed("2026-12-06T10:00:00Z", now)).toBe("3 días");
    expect(describeElapsed(null, now)).toBe("");
  });
});
