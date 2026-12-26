import { describe, expect, it } from "vitest";
import { isKitchenLineDone, selectKitchenLines } from "../kitchen-lines";
import { resolveKitchenStationId } from "../kitchen-routing";

const station = (id: string) => ({
  id,
  name: id,
  workMode: "TEAM" as const,
  printer: null,
});

describe("resolveKitchenStationId", () => {
  const routing = {
    stations: [station("cold"), station("hot")],
    stationIdByCategory: new Map([["tacos", "hot"]]),
    stationIdByItem: new Map([["taco-frio", "cold"]]),
  };

  it("prefers the dish's own kitchen over its category's", () => {
    expect(resolveKitchenStationId(routing, { menuItemId: "taco", categoryId: "tacos" })).toBe("hot");
    expect(resolveKitchenStationId(routing, { menuItemId: "taco-frio", categoryId: "tacos" })).toBe(
      "cold",
    );
  });

  it("leaves a dish without a kitchen unassigned", () => {
    expect(resolveKitchenStationId(routing, { menuItemId: "x", categoryId: "postres" })).toBeNull();
    expect(resolveKitchenStationId(routing, { menuItemId: "x", categoryId: null })).toBeNull();
  });

  it("sends everything to the only kitchen", () => {
    expect(
      resolveKitchenStationId(
        { ...routing, stations: [station("hot")] },
        { menuItemId: "x", categoryId: null },
      ),
    ).toBe("hot");
  });
});

describe("kitchen lines", () => {
  it("replaces a combo with its dishes", () => {
    const lines = [
      { id: "combo", comboParentLineId: null },
      { id: "taco", comboParentLineId: "combo" },
      { id: "agua", comboParentLineId: null },
    ];
    expect(selectKitchenLines(lines).map((l) => l.id)).toEqual(["taco", "agua"]);
  });

  it("treats one more unit of a finished dish as pending", () => {
    expect(isKitchenLineDone({ qty: 2, completedQty: 2, kdsItemStatus: "READY" })).toBe(true);
    expect(isKitchenLineDone({ qty: 3, completedQty: 2, kdsItemStatus: "READY" })).toBe(false);
    expect(isKitchenLineDone({ qty: 1, completedQty: 0, kdsItemStatus: "DELIVERED" })).toBe(true);
  });
});
