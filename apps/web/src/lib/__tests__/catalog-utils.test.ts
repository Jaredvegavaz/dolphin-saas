import { describe, expect, it } from "vitest";
import {
  describeGroupRule,
  describeRuleEffect,
  formatMenuPrice,
  formatServiceHours,
  groupByCategory,
} from "@/components/catalog/catalog-utils";
import type { CatalogCategoryDto, CatalogMenuItemDto } from "@/components/catalog/types";

const size = (priceCents: number, isActive = true) => ({
  id: String(priceCents),
  name: "Tamaño",
  sku: null,
  barcode: null,
  priceCents,
  isActive,
});

describe("formatMenuPrice", () => {
  it("shows the lowest active size, because sizes replace the base price", () => {
    expect(formatMenuPrice({ basePriceCents: 29500, variants: [] })).toBe("$295.00");
    expect(
      formatMenuPrice({ basePriceCents: 100, variants: [size(5000, false), size(29500), size(19500)] }),
    ).toBe("Desde $195.00");
    expect(formatMenuPrice({ basePriceCents: 100, variants: [size(6500)] })).toBe("$65.00");
  });
});

describe("describeGroupRule", () => {
  it("says in words how many options are chosen", () => {
    const rule = { selectionType: "MULTI", minSelect: 0, maxSelect: 3, isRequired: false } as const;
    expect(describeGroupRule(rule)).toBe("Opcional, hasta 3");
    expect(describeGroupRule({ ...rule, minSelect: 1 })).toBe("Obligatorio, de 1 a 3");
    expect(describeGroupRule({ ...rule, minSelect: 3 })).toBe("Obligatorio, elige 3");
    expect(
      describeGroupRule({ selectionType: "SINGLE", minSelect: 0, maxSelect: 1, isRequired: true }),
    ).toBe("Obligatorio, elige 1");
  });
});

describe("describeRuleEffect", () => {
  it("does not show a zero discount as a discount", () => {
    const rule = { computeType: "PERCENT_DISCOUNT", fixedPriceCents: null } as const;
    expect(describeRuleEffect({ ...rule, discountBps: 0 })).toBe("Precio normal");
    expect(describeRuleEffect({ ...rule, discountBps: 2000 })).toBe("20% de descuento");
  });
});

describe("formatServiceHours", () => {
  it("says nothing when the category is sold all day", () => {
    expect(formatServiceHours({ availableFromHour: 0, availableUntilHour: 24 })).toBeNull();
    expect(formatServiceHours({ availableFromHour: 7, availableUntilHour: 12.5 })).toBe(
      "De 07:00 a 12:30",
    );
  });
});

describe("groupByCategory", () => {
  it("keeps the menu order and never loses a dish without category", () => {
    const categories = [
      { id: "b", name: "Bebidas" },
      { id: "a", name: "Antojitos" },
      { id: "c", name: "Vacía" },
    ] as CatalogCategoryDto[];
    const items = [
      { id: "1", categoryId: "a" },
      { id: "2", categoryId: null },
      { id: "3", categoryId: "b" },
      { id: "4", categoryId: "gone" },
    ] as CatalogMenuItemDto[];
    expect(groupByCategory(items, categories).map((s) => [s.name, s.items.map((i) => i.id)])).toEqual([
      ["Bebidas", ["3"]],
      ["Antojitos", ["1"]],
      ["Sin categoría", ["2", "4"]],
    ]);
  });
});
