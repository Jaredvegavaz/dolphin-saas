import { describe, expect, it } from "vitest";
import {
  keepDeclaredAllergy,
  kitchenAllergyAlerts,
  readDeclaredAllergy,
  writeDeclaredAllergy,
} from "@/lib/allergy-note";

describe("declared allergy in the order note", () => {
  it("adds, replaces and removes the allergy without touching other notes", () => {
    const added = writeDeclaredAllergy("Todo junto", "mariscos");
    expect(added).toBe("Alergia: mariscos · Todo junto");
    const replaced = writeDeclaredAllergy(added, "nuez");
    expect(replaced).toBe("Alergia: nuez · Todo junto");
    expect(readDeclaredAllergy(replaced)).toBe("nuez");
    expect(writeDeclaredAllergy(replaced, "")).toBe("Todo junto");
  });

  it("keeps the allergy when a later round brings another note", () => {
    expect(keepDeclaredAllergy("Alergia: mariscos", "Sin prisa")).toBe(
      "Alergia: mariscos · Sin prisa",
    );
    expect(keepDeclaredAllergy("Alergia severa a mariscos", null)).toBe(
      "Alergia severa a mariscos",
    );
  });

  it("keeps both allergies when a second guest declares another one", () => {
    expect(
      readDeclaredAllergy(keepDeclaredAllergy("Alergia: mariscos", "Alergia: nuez")),
    ).toBe("mariscos, nuez");
  });

  it("keeps the allergy when the combined note is too long", () => {
    expect(writeDeclaredAllergy("x".repeat(400), "gluten")).toMatch(/^Alergia: gluten/);
  });

  it("prints an alert only for orders with an allergy", () => {
    expect(kitchenAllergyAlerts({ hasAllergy: false, kitchenNote: "Todo junto" })).toEqual([]);
    expect(kitchenAllergyAlerts({ hasAllergy: true, kitchenNote: null })).toEqual([
      "Confirmar con quien tomó el pedido",
    ]);
    expect(
      kitchenAllergyAlerts({ hasAllergy: true, kitchenNote: null }, ["Alergia: nuez", null]),
    ).toEqual(["nuez"]);
  });
});
