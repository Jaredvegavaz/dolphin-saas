import { describe, expect, it } from "vitest";
import { parseMenuPaste } from "../menu-paste";
import { parseRecipePaste } from "../recipe-paste";

const short = (text: string) =>
  parseMenuPaste(text).dishes.map((d) => [d.name, d.priceCents, d.category]);

describe("parseMenuPaste", () => {
  it("reads name, price and category copied from Excel", () => {
    expect(short("Tacos\t$85\tTacos\nRibeye\t1,250.50\tCortes")).toEqual([
      ["Tacos", 8_500, "Tacos"],
      ["Ribeye", 125_050, "Cortes"],
    ]);
  });

  it("follows the names of the columns in any order", () => {
    expect(short("Categoría,Precio,Platillo\nBebidas,35,Agua de jamaica")).toEqual([
      ["Agua de jamaica", 3_500, "Bebidas"],
    ]);
  });

  it("reads a menu written the way it is printed", () => {
    expect(short("ENTRADAS\nGuacamole ..... $120\nTostada de atún (2 pzas) 145\n\nBEBIDAS\nAgua 30")).toEqual([
      ["Guacamole", 12_000, "ENTRADAS"],
      ["Tostada de atún (2 pzas)", 14_500, "ENTRADAS"],
      ["Agua", 3_000, "BEBIDAS"],
    ]);
  });

  it("sees that the first column is the category when it repeats", () => {
    expect(short("Tacos\tPastor\t85\nTacos\tBistec\t90")).toEqual([
      ["Pastor", 8_500, "Tacos"],
      ["Bistec", 9_000, "Tacos"],
    ]);
  });

  it("keeps the thousands of a price written with a comma", () => {
    expect(short("Ribeye $1,200")).toEqual([["Ribeye", 120_000, null]]);
  });

  it("says what it could not use instead of guessing", () => {
    const { dishes, problems } = parseMenuPaste("Tacos\t85\nTacos\t85\nMole\tpreguntar\tFuertes\nSopa del día");
    expect(dishes).toHaveLength(1);
    expect(problems).toHaveLength(3);
  });
});

describe("parseRecipePaste", () => {
  it("reads units the way people write them and the dish only once", () => {
    const { recipes, problems } = parseRecipePaste(
      "Platillo\tIngrediente\tCantidad\tUnidad\nPastor\tCerdo\t0.12\tKilos\n\tTortilla\t3\tpzas\n\tPiña\t30 gr\t",
    );
    expect(problems).toEqual([]);
    expect(recipes).toEqual([
      {
        dish: "Pastor",
        lines: [
          { ingredient: "Cerdo", qty: "0.12", unit: "kg" },
          { ingredient: "Tortilla", qty: "3", unit: "pieza" },
          { ingredient: "Piña", qty: "30", unit: "g" },
        ],
      },
    ]);
  });

  it("does not accept a unit it does not know", () => {
    const { recipes, problems } = parseRecipePaste("Pastor\tSal\t1\tpizca");
    expect(recipes).toEqual([]);
    expect(problems[0]).toContain("no conocemos la unidad");
  });
});
