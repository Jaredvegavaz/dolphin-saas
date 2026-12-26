import { describe, expect, it } from "vitest";
import { upsertCategorySchema } from "../catalog";
import { upsertKitchenStationSchema } from "../kitchens";

describe("kitchen schemas", () => {
  it("needs only a name; the printer is optional", () => {
    expect(upsertKitchenStationSchema.parse({ name: "  Cocina fría " })).toEqual({
      name: "Cocina fría",
      printerId: null,
      usesScreen: true,
      workMode: "TEAM",
      categoryIds: [],
      isActive: true,
    });
    expect(upsertKitchenStationSchema.safeParse({ name: "a" }).success).toBe(false);
  });

  it("tells removing a kitchen apart from not touching it", () => {
    expect(upsertCategorySchema.parse({ name: "Tacos" }).kitchenStationId).toBeUndefined();
    expect(
      upsertCategorySchema.parse({ name: "Tacos", kitchenStationId: null }).kitchenStationId,
    ).toBeNull();
  });
});
