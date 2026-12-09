import { describe, expect, it } from "vitest";
import {
  applyAvcoIncoming,
  computeDishFoodCost,
  convertQuantity,
  explodeRecipe,
  type InventoryItemCostSpec,
  type RecipeSpec,
} from "@dolphin/domain";
import {
  completePrepBatchOrderSchema,
  computeLiveStockValuationCents,
  createPrepBatchOrderSchema,
  openStockCountSchema,
  parseNonNegativeQty,
  parsePositiveFactor,
  parsePositiveQty,
  recordWasteSchema,
  saveStockCountLinesSchema,
  toDomainItemSpec,
  toDomainUom,
  upsertInventoryItemSchema,
  upsertRecipeSchema,
} from "../inventory";

describe("inventory quantity and factor parsers", () => {
  it("normalizes positive and non-negative decimal quantities to 4 places", () => {
    expect(parsePositiveQty("12.5")).toBe("12.5000");
    expect(parsePositiveQty(180)).toBe("180.0000");
    expect(parsePositiveQty("0")).toBeNull();
    expect(parsePositiveQty("-3")).toBeNull();
    expect(parsePositiveQty("1.12345")).toBeNull();

    expect(parseNonNegativeQty("0")).toBe("0.0000");
    expect(parseNonNegativeQty("4.25")).toBe("4.2500");
    expect(parseNonNegativeQty("-0.5")).toBeNull();

    expect(parsePositiveFactor("180")).toBe("180.00000000");
    expect(parsePositiveFactor("0.001")).toBe("0.00100000");
    expect(parsePositiveFactor("0")).toBeNull();
  });

  it("computes live stock valuation using AVCO sub-cent precision", () => {
    expect(computeLiveStockValuationCents("1000.0000", 38, 0)).toBe(38000);
    expect(computeLiveStockValuationCents("25.0000", 0, 8000)).toBe(20);
    expect(computeLiveStockValuationCents("-5.0000", 100, 0)).toBe(0);
  });
});

describe("upsertInventoryItemSchema", () => {
  it("validates item with cross-dimension UoM alias and reorder rule", () => {
    const parsed = upsertInventoryItemSchema.safeParse({
      name: "Aguacate Hass",
      sku: "ING-AGUACATE",
      categoryName: "Frutas y Verduras",
      isIngredient: true,
      isPrepBatch: false,
      isPurchasable: true,
      trackInventory: true,
      stockUomId: "uom_g",
      purchaseUomId: "uom_kg",
      alias: {
        uomId: "uom_pieza",
        customToStock: "180",
        barcode: "75010001",
      },
      reorderRule: {
        zoneId: "zone_cold",
        minQty: "4000",
        maxQty: "15000",
        safetyDays: 2,
      },
      initialStock: {
        zoneId: "zone_cold",
        quantity: "12000",
        unitCostCents: 9,
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.alias?.customToStock).toBe("180.00000000");
      expect(parsed.data.reorderRule?.minQty).toBe("4000.0000");
    }
  });

  it("rejects reorder rules where maxQty < minQty", () => {
    const invalid = upsertInventoryItemSchema.safeParse({
      name: "Limón Colima",
      categoryName: "Frutas",
      stockUomId: "uom_g",
      purchaseUomId: "uom_kg",
      reorderRule: {
        zoneId: "zone_cold",
        minQty: "5000",
        maxQty: "2000",
        safetyDays: 1,
      },
    });
    expect(invalid.success).toBe(false);
  });
});

describe("waste and blind cycle count schemas", () => {
  it("validates 10-second waste logger payload and blocks zero/negative waste", () => {
    expect(
      recordWasteSchema.safeParse({
        itemId: "item_camaron",
        zoneId: "zone_cold",
        qty: "250.5",
        uomId: "uom_g",
        wasteReasonId: "reason_spoil",
        notes: "Cadena de frío abierta",
      }).success,
    ).toBe(true);

    expect(
      recordWasteSchema.safeParse({
        itemId: "item_camaron",
        zoneId: "zone_cold",
        qty: "0",
        uomId: "uom_g",
        wasteReasonId: "reason_spoil",
      }).success,
    ).toBe(false);
  });

  it("validates cycle count session creation and line saves", () => {
    const opened = openStockCountSchema.parse({
      name: "Conteo Cámara Fría",
      zoneId: "zone_cold",
    });
    expect(opened.blindMode).toBe(true);

    const saved = saveStockCountLinesSchema.safeParse({
      sessionId: "count_1",
      lines: [
        { lineId: "line_1", countedQty: "7.5", countUomId: "uom_kg" },
        { lineId: "line_2", countedQty: "", countUomId: "uom_g" },
      ],
    });
    expect(saved.success).toBe(true);
    if (saved.success) {
      expect(saved.data.lines[0]?.countedQty).toBe("7.5000");
      expect(saved.data.lines[1]?.countedQty).toBeNull();
    }
  });
});

describe("recipe builder, prep batch schemas, and domain integration", () => {
  it("validates recipe trim yieldPct, target binding, and prevents self-referencing sub-recipes", () => {
    const valid = upsertRecipeSchema.safeParse({
      name: "Escandallo Aguachile Verde",
      mode: "BACKFLUSH_ON_SALE",
      menuItemId: "menu_aguachile",
      outputQty: "1",
      outputUomId: "uom_pieza",
      batchYieldPct: "100",
      prepMinutes: 10,
      lines: [
        { componentItemId: "item_camaron", netQty: "180", yieldPct: "90", uomId: "uom_g" },
        { componentItemId: "item_limon", netQty: "90", yieldPct: "45", uomId: "uom_g" },
      ],
    });
    expect(valid.success).toBe(true);

    const selfCycle = upsertRecipeSchema.safeParse({
      name: "Salsa Verde Casa",
      mode: "BATCH_PREP",
      outputInventoryItemId: "item_salsa",
      outputQty: "10",
      outputUomId: "uom_L",
      batchYieldPct: "90",
      lines: [
        { componentItemId: "item_salsa", netQty: "1", yieldPct: "100", uomId: "uom_L" },
      ],
    });
    expect(selfCycle.success).toBe(false);

    const invalidTrim = upsertRecipeSchema.safeParse({
      name: "Receta mala",
      mode: "BACKFLUSH_ON_SALE",
      menuItemId: "menu_1",
      outputQty: "1",
      outputUomId: "uom_pieza",
      lines: [
        { componentItemId: "item_1", netQty: "100", yieldPct: "120", uomId: "uom_g" },
      ],
    });
    expect(invalidTrim.success).toBe(false);
  });

  it("validates prep batch order start and completion schemas", () => {
    expect(
      createPrepBatchOrderSchema.safeParse({
        recipeId: "rec_salsa",
        plannedQty: "10",
        srcZoneId: "zone_cocina",
        destZoneId: "zone_cold",
      }).success,
    ).toBe(true);

    expect(
      completePrepBatchOrderSchema.safeParse({
        batchOrderId: "batch_1",
        producedQty: "9.25",
      }).success,
    ).toBe(true);
  });

  it("converts cross-dimension aliases, computes live food cost %, and updates AVCO on prep batch", () => {
    const gram = toDomainUom({
      id: "uom_g",
      symbol: "g",
      name: "Gramo",
      dimension: "WEIGHT",
      absoluteFactor: "1",
    });
    const piece = toDomainUom({
      id: "uom_pza",
      symbol: "pieza",
      name: "Pieza",
      dimension: "UNIT",
      absoluteFactor: "1",
    });

    const avocado = toDomainItemSpec({
      id: "item_avocado",
      name: "Aguacate Hass",
      trackInventory: true,
      stockUom: {
        id: "uom_g",
        symbol: "g",
        name: "Gramo",
        dimension: "WEIGHT",
        absoluteFactor: "1",
      },
      aliases: [
        {
          id: "alias_1",
          uom: {
            id: "uom_pza",
            symbol: "pieza",
            name: "Pieza",
            dimension: "UNIT",
            absoluteFactor: "1",
          },
          customToStock: "180",
        },
      ],
      avgUnitCostCents: 9,
      avgCostSubCents: 0,
    });

    const gramsNeeded = convertQuantity({
      qty: "2",
      fromUom: piece,
      toUom: gram,
      item: avocado,
    });
    expect(gramsNeeded.toString()).toBe("360");

    const itemsById: Record<string, InventoryItemCostSpec> = {
      item_avocado: avocado,
    };
    const recipesByItemId: Record<string, RecipeSpec> = {
      "menu:guac": {
        itemId: "menu:guac",
        yieldQty: 1,
        yieldUom: piece,
        batchYieldPct: 100,
        lines: [
          // 1 pieza = 180g net; 75% trim -> 240g gross * 9 cents/g = 2160 cents ($21.60)
          { itemId: "item_avocado", netQty: 1, uom: piece, yieldPct: 75 },
        ],
      },
    };

    const explosion = explodeRecipe({
      rootItemId: "menu:guac",
      qty: 1,
      mode: "COSTING_ROLLUP",
      recipesByItemId,
      itemsById,
    });
    expect(explosion.totalCostCents).toBe(2160);

    const costing = computeDishFoodCost({
      sellingPriceCents: 10800,
      explosion,
    });
    expect(costing.foodCostPct.toString()).toBe("20");
    expect(costing.grossMarginCents).toBe(8640);

    const avco = applyAvcoIncoming({
      priorQty: "2.0000",
      priorAvgUnitCostCents: 4000,
      priorAvgCostSubCents: 0,
      incomingQty: "8.0000",
      incomingTotalCostCents: 36000,
    });
    expect(avco.newQty.toString()).toBe("10");
    expect(avco.avgUnitCostCents).toBe(4400);
  });
});
