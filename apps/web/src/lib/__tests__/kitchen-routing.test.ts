import { describe, expect, it } from "vitest";
import { isKitchenLineDone, selectKitchenLines } from "../kitchen-lines";
import {
  isPaperOnlyDish,
  resolveKitchenStationId,
  resolveScreenStationId,
} from "../kitchen-routing";

const printer = { id: "p", name: "Caliente", paperSize: "MM_80" as const };

const station = (id: string, usesScreen = true) => ({
  id,
  name: id,
  workMode: "TEAM" as const,
  printer: usesScreen ? null : printer,
  usesScreen,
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

describe("kitchens without a screen", () => {
  const taco = { menuItemId: "taco", categoryId: "tacos" };
  const soup = { menuItemId: "soup", categoryId: "sopas" };
  const cake = { menuItemId: "cake", categoryId: "postres" };
  const routing = {
    stations: [station("cold"), station("hot", false)],
    stationIdByCategory: new Map([
      ["tacos", "hot"],
      ["sopas", "cold"],
    ]),
    stationIdByItem: new Map<string, string>(),
    fallbackPrinter: printer,
  };

  it("only treats the dishes of paper kitchens as paper", () => {
    expect(isPaperOnlyDish(routing, taco)).toBe(true);
    expect(isPaperOnlyDish(routing, soup)).toBe(false);
  });

  it("keeps a dish without a kitchen on screen while any screen is left", () => {
    expect(isPaperOnlyDish(routing, cake)).toBe(false);
    const allPaper = { ...routing, stations: [station("cold", false), station("hot", false)] };
    expect(isPaperOnlyDish(allPaper, cake)).toBe(true);
    expect(isPaperOnlyDish({ ...allPaper, fallbackPrinter: null }, cake)).toBe(false);
  });

  it("shows a paper kitchen's dish on every screen when it has to be on one", () => {
    expect(resolveScreenStationId(routing, soup)).toBe("cold");
    expect(resolveScreenStationId(routing, taco)).toBeNull();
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
