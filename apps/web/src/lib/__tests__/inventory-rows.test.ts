import { describe, expect, it } from "vitest";
import { getFoodCostStatus } from "@/components/inventory/recipe-rows";
import { buildStockRows, formatStockQty } from "@/components/inventory/stock-rows";
import type { InventoryItemDto } from "@/components/inventory/types";

function item(name: string, patch: Partial<InventoryItemDto> = {}): InventoryItemDto {
  return {
    id: name,
    name,
    sku: null,
    barcode: null,
    categoryName: "Ingredientes",
    menuItemId: null,
    menuItemName: null,
    isIngredient: true,
    isPrepBatch: false,
    isPurchasable: true,
    trackInventory: true,
    isActive: true,
    stockUomId: "g",
    stockUomSymbol: "g",
    purchaseUomId: "kg",
    purchaseUomSymbol: "kg",
    avgUnitCostCents: 10,
    avgCostSubCents: 0,
    lastCostCents: 10,
    onHandQty: "100",
    reservedQty: "0",
    incomingQty: "0",
    valuationCents: 1000,
    isLowStock: false,
    isNegativeStock: false,
    aliases: [],
    balances: [
      {
        zoneId: "cold",
        zoneName: "Cámara",
        quantity: "100",
        reservedQty: "0",
        lastCountedAt: null,
      },
    ],
    reorderRules: [
      { id: "r", zoneId: "cold", zoneName: "Cámara", minQty: "50", maxQty: "200", safetyDays: 2 },
    ],
    ...patch,
  };
}

const NO_FILTERS = { zoneId: "all", status: "all", search: "" } as const;

describe("inventory list rows", () => {
  it("puts negative and low stock first, then sorts by name", () => {
    const rows = buildStockRows(
      [
        item("Tomate"),
        item("Aguacate"),
        item("Zanahoria", { isLowStock: true }),
        item("Limón", { onHandQty: "-3", isLowStock: true, isNegativeStock: true }),
        item("Sal", { reorderRules: [] }),
      ],
      NO_FILTERS,
    );
    expect(rows.map((row) => [row.item.name, row.status])).toEqual([
      ["Limón", "negative"],
      ["Zanahoria", "low"],
      ["Aguacate", "ok"],
      ["Sal", "unset"],
      ["Tomate", "ok"],
    ]);
  });

  it("filters by zone, status and code", () => {
    const items = [
      item("Tomate", { sku: "ING-TOM" }),
      item("Ron", { balances: [], reorderRules: [] }),
      item("Salsa", { isPrepBatch: true }),
    ];
    const names = (filters: Parameters<typeof buildStockRows>[1]) =>
      buildStockRows(items, filters).map((row) => row.item.name);
    expect(names({ ...NO_FILTERS, zoneId: "cold" })).toEqual(["Salsa", "Tomate"]);
    expect(names({ ...NO_FILTERS, status: "prep" })).toEqual(["Salsa"]);
    expect(names({ ...NO_FILTERS, search: "ing-tom" })).toEqual(["Tomate"]);
  });

  it("formats quantities with thousands", () => {
    expect(formatStockQty("11906.67", "g")).toBe("11,906.67 g");
    expect(formatStockQty("-1200", "ml")).toBe("-1,200 ml");
    expect(formatStockQty("72.0000", "pieza")).toBe("72 pieza");
  });

  it("classifies food cost against the target", () => {
    expect(getFoodCostStatus(30).label).toBe("Saludable");
    expect(getFoodCostStatus(34.5).label).toBe("Revisar costo");
    expect(getFoodCostStatus(35.1).label).toBe("Costo alto");
  });
});
