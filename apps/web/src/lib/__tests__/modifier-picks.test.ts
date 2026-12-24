import { describe, expect, it } from "vitest";
import {
  describeMissingPicks,
  getExcludedOptionIds,
  summarizeModifierPicks,
  toggleModifierPick,
} from "../modifier-picks";

const option = (id: string, priceExtraCents = 0, excludedOptionIds: string[] = []) => ({
  id,
  name: id,
  priceExtraCents,
  excludedOptionIds,
  sequence: 0,
});
const spice = {
  id: "spice",
  name: "Nivel de Picante",
  selectionType: "SINGLE" as const,
  minSelect: 0,
  maxSelect: 1,
  isRequired: true,
  options: [option("mild"), option("habanero", 1500, ["cream"])],
};
const extras = {
  id: "extras",
  name: "Extras",
  selectionType: "MULTI" as const,
  minSelect: 0,
  maxSelect: 1,
  isRequired: false,
  options: [option("cream", 1000), option("avocado", 3500)],
};

describe("modifier picks", () => {
  it("names the required choice that is missing and its dish", () => {
    expect(describeMissingPicks([extras, spice], {})).toBe("Elige Nivel de Picante");
    expect(describeMissingPicks([spice], {}, "Tacos")).toBe("Elige Nivel de Picante de Tacos");
    expect(describeMissingPicks([spice], { spice: ["mild"] })).toBeNull();
  });

  it("replaces a single choice and refuses to exceed the maximum", () => {
    expect(toggleModifierPick({ spice: ["mild"] }, spice, "habanero")).toEqual({
      spice: ["habanero"],
    });
    expect(toggleModifierPick({ extras: ["cream"] }, extras, "avocado")).toBeNull();
    expect(toggleModifierPick({ extras: ["cream"] }, extras, "cream")).toEqual({ extras: [] });
  });

  it("adds up prices and exclusions", () => {
    const picks = { spice: ["habanero"], extras: ["avocado"] };
    expect(summarizeModifierPicks([spice, extras], picks)).toEqual({
      selections: [
        { groupId: "spice", optionId: "habanero" },
        { groupId: "extras", optionId: "avocado" },
      ],
      extraCents: 5000,
      names: ["habanero", "avocado"],
    });
    expect([...getExcludedOptionIds([spice, extras], picks)]).toEqual(["cream"]);
  });
});
