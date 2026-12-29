import { describe, expect, it } from "vitest";
import { areOppositeOptions } from "../modifier-picks";

describe("areOppositeOptions", () => {
  it("sees that one takes away what the other adds", () => {
    expect(areOppositeOptions("Sin cebolla", "Con cebolla morada")).toBe(true);
    expect(areOppositeOptions("Extra de limón", "Sin limon")).toBe(true);
  });

  it("lets everything else go together", () => {
    expect(areOppositeOptions("Sin cebolla", "Sin cilantro")).toBe(false);
    expect(areOppositeOptions("Con queso", "Sin cebolla")).toBe(false);
    expect(areOppositeOptions("Término medio", "Sin sal")).toBe(false);
    expect(areOppositeOptions("Con queso", "Extra queso")).toBe(false);
  });
});
