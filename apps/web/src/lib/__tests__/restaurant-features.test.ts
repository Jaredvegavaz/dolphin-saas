import { describe, expect, it } from "vitest";
import {
  hiddenFeaturesForNewRestaurant,
  parseHiddenFeatures,
  RESTAURANT_FEATURE_INFO,
  RESTAURANT_FEATURES,
} from "@/lib/restaurant-features";

describe("parts of Dolphin in use", () => {
  it("explains every part that can be turned off", () => {
    expect(RESTAURANT_FEATURE_INFO.map((info) => info.id)).toEqual([...RESTAURANT_FEATURES]);
  });

  it("starts a new restaurant with what it said it does", () => {
    expect(hiddenFeaturesForNewRestaurant(["tables"])).not.toContain("tables");
    expect(hiddenFeaturesForNewRestaurant(["counter"])).toContain("tables");
    expect(hiddenFeaturesForNewRestaurant(["counter", "delivery"])).not.toContain("online");
    expect(hiddenFeaturesForNewRestaurant(["tables"])).toEqual(
      expect.arrayContaining(["inventory", "customers", "schedules", "online", "finance"]),
    );
  });

  it("ignores values it does not know", () => {
    expect(parseHiddenFeatures(["finance", "teleport", "tables"])).toEqual(["tables", "finance"]);
  });
});
