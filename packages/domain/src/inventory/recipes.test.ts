import { describe, expect, it } from "vitest";
import {
  CircularRecipeError,
  RecipeValidationError,
  computeDishFoodCost,
  explodeRecipe,
  type InventoryItemCostSpec,
  type RecipeSpec,
} from "./recipes";
import type { UomDefinition } from "./uom";

const GRAM: UomDefinition = {
  id: "g",
  categoryId: "weight",
  absoluteFactor: 1,
};

const KG: UomDefinition = {
  id: "kg",
  categoryId: "weight",
  absoluteFactor: 1000,
};

const PIECE: UomDefinition = {
  id: "pza",
  categoryId: "count",
  absoluteFactor: 1,
};

const PORTION: UomDefinition = {
  id: "portion",
  categoryId: "serving",
  absoluteFactor: 1,
};

describe("inventory/recipes", () => {
  const itemsById: Record<string, InventoryItemCostSpec> = {
    aguacate: {
      id: "aguacate",
      name: "Aguacate Hass",
      stockUom: GRAM,
      aliases: [{ uom: PIECE, customToStock: 180 }],
      avgUnitCostCents: 8, // $80/kg = 8 cents/g
    },
    jitomate: {
      id: "jitomate",
      name: "Jitomate",
      stockUom: GRAM,
      avgUnitCostCents: 3,
    },
    cebolla: {
      id: "cebolla",
      name: "Cebolla",
      stockUom: GRAM,
      avgUnitCostCents: 2,
    },
    cilantro: {
      id: "cilantro",
      name: "Cilantro",
      stockUom: GRAM,
      avgUnitCostCents: 0,
      avgCostSubCents: 8000, // 0.8 cents/g
    },
    aceite: {
      id: "aceite",
      name: "Aceite para freír",
      stockUom: GRAM,
      avgUnitCostCents: 5,
    },
    salsa: {
      id: "salsa",
      name: "Salsa Roja",
      stockUom: GRAM,
      avgUnitCostCents: 4,
    },
    pico: {
      id: "pico",
      name: "Pico de Gallo",
      stockUom: GRAM,
      avgUnitCostCents: 3,
    },
    guacamole: {
      id: "guacamole",
      name: "Guacamole",
      stockUom: PORTION,
    },
    refresco: {
      id: "refresco",
      name: "Refresco 355ml",
      stockUom: PIECE,
      avgUnitCostCents: 1200,
    },
    servilleta: {
      id: "servilleta",
      name: "Servilleta",
      stockUom: PIECE,
      avgUnitCostCents: 10,
      isStockTracked: false,
    },
  };

  it("explodes nested recipes, applies trim yieldPct and batchYieldPct, and merges duplicate leaf ingredients", () => {
    const recipes: Record<string, RecipeSpec> = {
      // Batch 1000g nominal, 80% batch yield -> 800g usable salsa
      salsa: {
        itemId: "salsa",
        yieldQty: 1,
        yieldUom: KG,
        batchYieldPct: 80,
        isStockedPrep: true,
        lines: [
          { itemId: "jitomate", netQty: 800, uom: GRAM, yieldPct: 100 },
          { itemId: "cebolla", netQty: 200, uom: GRAM, yieldPct: 80 }, // gross 250g per batch
        ],
      },
      // Phantom sub-recipe (isStockedPrep = false)
      pico: {
        itemId: "pico",
        yieldQty: 500,
        yieldUom: GRAM,
        batchYieldPct: 100,
        lines: [
          { itemId: "cebolla", netQty: 100, uom: GRAM, yieldPct: 100 },
          { itemId: "cilantro", netQty: 50, uom: GRAM, yieldPct: 100 },
        ],
      },
      guacamole: {
        itemId: "guacamole",
        yieldQty: 1,
        yieldUom: PORTION,
        lines: [
          // 1 pieza aguacate (180g) at 75% yield -> gross 240g
          { itemId: "aguacate", netQty: 1, uom: PIECE, yieldPct: 75 },
          // 80g salsa -> 80 / 800 = 0.1 batch -> jitomate 80g, cebolla net 20g / gross 25g
          { itemId: "salsa", netQty: 80, uom: GRAM },
          // 100g pico -> 0.2 batch -> cebolla 20g, cilantro 10g
          { itemId: "pico", netQty: 100, uom: GRAM },
          // Direct cebolla: 0.01 kg = 10g
          { itemId: "cebolla", netQty: "0.01", uom: KG, yieldPct: 100 },
          // Costing allowance only (excluded from POS backflush)
          {
            itemId: "aceite",
            netQty: 10,
            uom: GRAM,
            includeInBackflush: false,
            includeInCosting: true,
          },
          // Non-stock-tracked consumable
          { itemId: "servilleta", netQty: 2, uom: PIECE },
        ],
      },
    };

    const costing = explodeRecipe({
      rootItemId: "guacamole",
      qty: 2,
      mode: "COSTING_ROLLUP",
      recipesByItemId: recipes,
      itemsById,
    });

    const byId = new Map(costing.ingredients.map((l) => [l.itemId, l]));
    // Aguacate: 2 * 180g = 360g net, 480g gross
    expect(byId.get("aguacate")?.netQty.toString()).toBe("360");
    expect(byId.get("aguacate")?.grossQty.toString()).toBe("480");
    expect(byId.get("aguacate")?.wasteQty.toString()).toBe("120");
    // Cebolla merged across salsa (2*20=40 net, 2*25=50 gross) + pico (2*20=40) + direct (2*10=20)
    expect(byId.get("cebolla")?.netQty.toString()).toBe("100");
    expect(byId.get("cebolla")?.grossQty.toString()).toBe("110");
    expect(byId.get("cebolla")?.sourceLineCount).toBe(3);
    // Cilantro: 2 * 10g = 20g * 0.8 cents/g = 16 cents
    expect(byId.get("cilantro")?.grossQty.toString()).toBe("20");
    expect(byId.get("cilantro")?.costCents).toBe(16);
    // Aceite included in costing
    expect(byId.get("aceite")?.grossQty.toString()).toBe("20");

    // Backflush mode stops at stocked sub-recipe "salsa", excludes aceite & servilleta, still explodes phantom "pico"
    const backflush = explodeRecipe({
      rootItemId: "guacamole",
      qty: 2,
      mode: "POS_BACKFLUSH",
      recipesByItemId: recipes,
      itemsById,
    });
    const bfMap = new Map(backflush.ingredients.map((l) => [l.itemId, l]));
    expect(bfMap.get("salsa")?.grossQty.toString()).toBe("160");
    expect(bfMap.has("jitomate")).toBe(false);
    expect(bfMap.has("aceite")).toBe(false);
    expect(bfMap.has("servilleta")).toBe(false);
    // Cebolla in backflush: pico (40g) + direct (20g) = 60g
    expect(bfMap.get("cebolla")?.grossQty.toString()).toBe("60");
  });

  it("handles diamond DAG sub-recipes without false cycle error and throws CircularRecipeError on true cycles", () => {
    const diamond: Record<string, RecipeSpec> = {
      root: {
        itemId: "root",
        yieldQty: 1,
        yieldUom: PORTION,
        lines: [
          { itemId: "salsa", netQty: 50, uom: GRAM },
          { itemId: "pico", netQty: 50, uom: GRAM },
        ],
      },
      salsa: {
        itemId: "salsa",
        yieldQty: 100,
        yieldUom: GRAM,
        lines: [{ itemId: "cebolla", netQty: 20, uom: GRAM }],
      },
      pico: {
        itemId: "pico",
        yieldQty: 100,
        yieldUom: GRAM,
        lines: [{ itemId: "cebolla", netQty: 30, uom: GRAM }],
      },
    };

    const res = explodeRecipe({
      rootItemId: "root",
      mode: "COSTING_ROLLUP",
      recipesByItemId: diamond,
      itemsById,
    });
    expect(res.ingredients).toHaveLength(1);
    expect(res.ingredients[0]?.grossQty.toString()).toBe("25");

    const cyclic: Record<string, RecipeSpec> = {
      root: {
        itemId: "root",
        yieldQty: 1,
        yieldUom: PORTION,
        lines: [{ itemId: "salsa", netQty: 100, uom: GRAM }],
      },
      salsa: {
        itemId: "salsa",
        yieldQty: 100,
        yieldUom: GRAM,
        lines: [{ itemId: "pico", netQty: 100, uom: GRAM }],
      },
      pico: {
        itemId: "pico",
        yieldQty: 100,
        yieldUom: GRAM,
        lines: [{ itemId: "salsa", netQty: 50, uom: GRAM }],
      },
    };

    let caught: unknown;
    try {
      explodeRecipe({
        rootItemId: "root",
        mode: "COSTING_ROLLUP",
        recipesByItemId: cyclic,
        itemsById,
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(CircularRecipeError);
    expect((caught as CircularRecipeError).cycle).toEqual([
      "salsa",
      "pico",
      "salsa",
    ]);
  });

  it("handles stock item without recipe, zero qty, and validation errors", () => {
    const simple = explodeRecipe({
      rootItemId: "refresco",
      qty: 3,
      mode: "POS_BACKFLUSH",
      recipesByItemId: {},
      itemsById,
    });
    expect(simple.ingredients).toHaveLength(1);
    expect(simple.ingredients[0]?.grossQty.toString()).toBe("3");
    expect(simple.totalCostCents).toBe(3600);

    const zero = explodeRecipe({
      rootItemId: "refresco",
      qty: 0,
      mode: "COSTING_ROLLUP",
      recipesByItemId: {},
      itemsById,
    });
    expect(zero.ingredients).toEqual([]);
    expect(zero.totalCostCents).toBe(0);

    expect(() =>
      explodeRecipe({
        rootItemId: "unknown",
        mode: "COSTING_ROLLUP",
        recipesByItemId: {},
        itemsById,
      })
    ).toThrow(RecipeValidationError);
  });

  it("computes dish food cost %, gross margin cents, and gross margin % across edge cases", () => {
    const normal = computeDishFoodCost({
      sellingPriceCents: 10000,
      totalCostCents: 3000,
    });
    expect(normal.totalCostCents).toBe(3000);
    expect(normal.grossMarginCents).toBe(7000);
    expect(normal.foodCostPct.toString()).toBe("30");
    expect(normal.grossMarginPct.toString()).toBe("70");
    expect(normal.foodCostBps).toBe(3000);
    expect(normal.grossMarginBps).toBe(7000);

    const fractional = computeDishFoodCost({
      sellingPriceCents: 3000,
      totalCostCents: 1000,
    });
    expect(fractional.foodCostPct.toString()).toBe("33.33");
    expect(fractional.grossMarginPct.toString()).toBe("66.67");
    expect(fractional.foodCostBps).toBe(3333);
    expect(fractional.grossMarginBps).toBe(6667);

    const comp = computeDishFoodCost({
      sellingPriceCents: 0,
      totalCostCents: 500,
    });
    expect(comp.grossMarginCents).toBe(-500);
    expect(comp.foodCostPct.toString()).toBe("0");

    const viaRecipe = computeDishFoodCost({
      sellingPriceCents: 5000,
      recipe: {
        rootItemId: "refresco",
        qty: 1,
        mode: "POS_BACKFLUSH",
        recipesByItemId: {},
        itemsById,
      },
    });
    expect(viaRecipe.totalCostCents).toBe(1200);
    expect(viaRecipe.foodCostPct.toString()).toBe("24");
    expect(viaRecipe.grossMarginCents).toBe(3800);
    expect(viaRecipe.grossMarginPct.toString()).toBe("76");
  });
});
