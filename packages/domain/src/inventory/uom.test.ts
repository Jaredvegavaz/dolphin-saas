import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import {
  UomConversionError,
  convertQuantity,
  convertUnitPrice,
  resolveUomTreeFactors,
  type ItemUomContext,
  type UomDefinition,
} from "./uom";

const GRAM: UomDefinition = {
  id: "uom-g",
  code: "g",
  name: "Gramo",
  categoryId: "weight",
  absoluteFactor: 1,
};

const KILOGRAM: UomDefinition = {
  id: "uom-kg",
  code: "kg",
  name: "Kilogramo",
  categoryId: "weight",
  absoluteFactor: 1000,
};

const POUND: UomDefinition = {
  id: "uom-lb",
  code: "lb",
  name: "Libra",
  categoryId: "weight",
  absoluteFactor: "453.59237",
};

const MILLILITER: UomDefinition = {
  id: "uom-ml",
  code: "ml",
  name: "Mililitro",
  categoryId: "volume",
  absoluteFactor: 1,
};

const LITER: UomDefinition = {
  id: "uom-l",
  code: "L",
  name: "Litro",
  categoryId: "volume",
  absoluteFactor: 1000,
};

const PIECE: UomDefinition = {
  id: "uom-pza",
  code: "pza",
  name: "Pieza",
  categoryId: "count",
  absoluteFactor: 1,
};

const DOZEN: UomDefinition = {
  id: "uom-doc",
  code: "doc",
  name: "Docena",
  categoryId: "count",
  absoluteFactor: 12,
};

const BOX_CUSTOM: UomDefinition = {
  id: "uom-caja",
  code: "caja",
  name: "Caja",
  categoryId: "custom-pack",
  absoluteFactor: 1,
  isConvertible: false,
};

const BAG_CUSTOM: UomDefinition = {
  id: "uom-bolsa",
  code: "bolsa",
  name: "Bolsa",
  categoryId: "custom-pack",
  absoluteFactor: 1,
  isConvertible: false,
};

describe("inventory/uom", () => {
  it("converts same-dimension quantities via absoluteFactor including zero and negative deltas", () => {
    expect(
      convertQuantity({ qty: 2.5, fromUom: KILOGRAM, toUom: GRAM }).toString()
    ).toBe("2500");
    expect(
      convertQuantity({ qty: 500, fromUom: GRAM, toUom: KILOGRAM }).toString()
    ).toBe("0.5");
    expect(
      convertQuantity({ qty: 1, fromUom: POUND, toUom: GRAM }).toFixed(5)
    ).toBe("453.59237");
    expect(
      convertQuantity({ qty: "-250", fromUom: GRAM, toUom: KILOGRAM }).toString()
    ).toBe("-0.25");
    expect(
      Object.is(
        convertQuantity({ qty: -0, fromUom: GRAM, toUom: KILOGRAM }).toNumber(),
        0
      )
    ).toBe(true);
    expect(
      convertQuantity({ qty: 1.5, fromUom: LITER, toUom: LITER }).toString()
    ).toBe("1.5");
  });

  it("bridges cross-dimension quantities via ItemUomAlias.customToStock (1 pieza aguacate = 180 g = 0.18 kg)", () => {
    const avocadoInGrams: ItemUomContext = {
      stockUom: GRAM,
      aliases: [{ id: "a1", uom: PIECE, customToStock: 180 }],
    };

    expect(
      convertQuantity({
        qty: 1,
        fromUom: PIECE,
        toUom: GRAM,
        item: avocadoInGrams,
      }).toString()
    ).toBe("180");

    expect(
      convertQuantity({
        qty: 1,
        fromUom: PIECE,
        toUom: KILOGRAM,
        item: avocadoInGrams,
      }).toString()
    ).toBe("0.18");

    expect(
      convertQuantity({
        qty: "0.36",
        fromUom: KILOGRAM,
        toUom: PIECE,
        item: avocadoInGrams,
      }).toString()
    ).toBe("2");

    // Same-dimension sibling of the alias (dozen -> piece -> g -> kg)
    expect(
      convertQuantity({
        qty: 1,
        fromUom: DOZEN,
        toUom: KILOGRAM,
        item: avocadoInGrams,
      }).toString()
    ).toBe("2.16");
  });

  it("supports multiple explicit non-convertible pack aliases on the same item", () => {
    const item: ItemUomContext = {
      stockUom: GRAM,
      aliases: [
        { uom: BOX_CUSTOM, customToStock: 9000 },
        { uom: BAG_CUSTOM, customToStock: 500 },
      ],
    };

    expect(
      convertQuantity({
        qty: 1,
        fromUom: BOX_CUSTOM,
        toUom: BAG_CUSTOM,
        item,
      }).toString()
    ).toBe("18");
  });

  it("resolves UoM tree absoluteFactor and rejects cycles and cross-category parents", () => {
    const flat = resolveUomTreeFactors([
      { id: "g", categoryId: "weight", parentId: null, factorToParent: 1 },
      { id: "kg", categoryId: "weight", parentId: "g", factorToParent: 1000 },
      { id: "ton", categoryId: "weight", parentId: "kg", factorToParent: 1000 },
    ]);
    expect(new Decimal(flat[2]!.absoluteFactor).toString()).toBe("1000000");

    expect(() =>
      resolveUomTreeFactors([
        { id: "a", categoryId: "w", parentId: "b", factorToParent: 2 },
        { id: "b", categoryId: "w", parentId: "a", factorToParent: 2 },
      ])
    ).toThrow(UomConversionError);

    expect(() =>
      resolveUomTreeFactors([
        { id: "g", categoryId: "weight", parentId: null, factorToParent: 1 },
        { id: "l", categoryId: "volume", parentId: "g", factorToParent: 1000 },
      ])
    ).toThrow(UomConversionError);
  });

  it("converts unit prices inversely and preserves sub-cent precision", () => {
    const avocado: ItemUomContext = {
      stockUom: GRAM,
      aliases: [{ uom: PIECE, customToStock: 180 }],
    };

    // $80.00 / kg -> $14.40 / pieza (180 g)
    const perPiece = convertUnitPrice({
      priceCents: 8000,
      fromUom: KILOGRAM,
      toUom: PIECE,
      item: avocado,
    });
    expect(perPiece.unitPriceCents).toBe(1440);
    expect(perPiece.flooredCents).toBe(1440);
    expect(perPiece.subCents).toBe(0);

    // Inverse round-trip: $14.40 / pieza -> $80.00 / kg
    const backToKg = convertUnitPrice({
      priceCents: 1440,
      fromUom: PIECE,
      toUom: KILOGRAM,
      item: avocado,
    });
    expect(backToKg.unitPriceCents).toBe(8000);
    expect(backToKg.exactCents.toString()).toBe("8000");

    // Small stock unit: $8.00 / kg -> 0.8 cents / g (0 cents + 8000 sub-cents)
    const perGram = convertUnitPrice({
      priceCents: 800,
      fromUom: KILOGRAM,
      toUom: GRAM,
    });
    expect(perGram.unitPriceCents).toBe(1);
    expect(perGram.flooredCents).toBe(0);
    expect(perGram.subCents).toBe(8000);
    expect(perGram.exactCents.toString()).toBe("0.8");

    // Round-trip from sub-cents back to kg
    const backFromSub = convertUnitPrice({
      priceCents: perGram.flooredCents,
      priceSubCents: perGram.subCents,
      fromUom: GRAM,
      toUom: KILOGRAM,
    });
    expect(backFromSub.unitPriceCents).toBe(800);
  });

  it("throws UomConversionError on incompatible dimensions, duplicate aliases, invalid factors, and invalid quantities", () => {
    expect(() =>
      convertQuantity({ qty: 1, fromUom: LITER, toUom: KILOGRAM })
    ).toThrow(UomConversionError);

    expect(() =>
      convertQuantity({
        qty: 1,
        fromUom: BOX_CUSTOM,
        toUom: BAG_CUSTOM,
      })
    ).toThrow(UomConversionError);

    expect(() =>
      convertQuantity({
        qty: 1,
        fromUom: PIECE,
        toUom: GRAM,
        item: {
          stockUom: GRAM,
          aliases: [
            { uom: PIECE, customToStock: 180 },
            { uom: PIECE, customToStock: 200 },
          ],
        },
      })
    ).toThrow(UomConversionError);

    expect(() =>
      convertQuantity({
        qty: Number.NaN,
        fromUom: GRAM,
        toUom: KILOGRAM,
      })
    ).toThrow(UomConversionError);

    expect(() =>
      convertQuantity({
        qty: 1,
        fromUom: { ...MILLILITER, absoluteFactor: 0 },
        toUom: LITER,
      })
    ).toThrow(UomConversionError);

    expect(() =>
      convertUnitPrice({
        priceCents: -10,
        fromUom: KILOGRAM,
        toUom: GRAM,
      })
    ).toThrow();
  });
});
