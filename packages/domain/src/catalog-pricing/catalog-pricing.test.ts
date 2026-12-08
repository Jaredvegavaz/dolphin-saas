import { describe, expect, it } from "vitest";
import {
  validateModifierSelections,
  calculateItemPricing,
  priceComboSelections,
  type ModifierGroupRule,
  type ComboGroupSpec,
} from "./index";

describe("catalog-pricing: modifiers and proportional combos", () => {
  const groups: ModifierGroupRule[] = [
    {
      id: "g-term",
      name: "Término",
      selectionType: "SINGLE",
      minSelection: 1,
      maxSelection: 1,
      isRequired: true,
      options: [
        { id: "opt-med", name: "Medio", priceExtraCents: 0, isAvailable: true },
        { id: "opt-well", name: "Bien Cocido", priceExtraCents: 0, isAvailable: true },
        { id: "opt-out", name: "Agotado", priceExtraCents: 0, isAvailable: false },
      ],
    },
    {
      id: "g-sauce",
      name: "Salsas",
      selectionType: "MULTI",
      minSelection: 0,
      maxSelection: 2,
      isRequired: false,
      options: [
        {
          id: "s-hab",
          name: "Habanero",
          priceExtraCents: 500,
          isAvailable: true,
          excludedOptionIds: ["s-sin"],
        },
        {
          id: "s-sin",
          name: "Sin picante",
          priceExtraCents: 0,
          isAvailable: true,
          excludedOptionIds: ["s-hab"],
        },
        { id: "s-verde", name: "Verde", priceExtraCents: 0, isAvailable: true },
        {
          id: "s-nota",
          name: "Especial",
          priceExtraCents: 1000,
          isAvailable: true,
          isCustomText: true,
        },
      ],
    },
  ];

  it("validates modifiers, custom text, and calculates item pricing", () => {
    const res = validateModifierSelections(groups, [
      { optionId: "opt-med", groupId: "g-term" },
      { optionId: "s-hab", groupId: "g-sauce" },
      { optionId: "s-nota", groupId: "g-sauce", customText: "  En vaso aparte " },
    ]);
    expect(res.isValid).toBe(true);
    expect(res.totalExtraCents).toBe(1500);
    expect(res.validatedModifiers[2]?.customText).toBe("En vaso aparte");

    const item = calculateItemPricing({
      basePriceCents: 15000,
      quantity: 2,
      modifierExtraCentsList: res.validatedModifiers.map((m) => m.priceExtraCents),
    });
    expect(item.unitPriceCents).toBe(16500);
    expect(item.totalPriceCents).toBe(33000);
  });

  it("rejects incompatible exclusions, duplicates, unavailable, and cardinality errors", () => {
    const conflict = validateModifierSelections(groups, [
      { optionId: "opt-med", groupId: "g-term" },
      { optionId: "s-hab", groupId: "g-sauce" },
      { optionId: "s-sin", groupId: "g-sauce" },
    ]);
    expect(conflict.isValid).toBe(false);
    expect(conflict.errors.some((e) => e.includes("incompatibles"))).toBe(true);

    expect(
      validateModifierSelections(groups, [
        { optionId: "opt-med", groupId: "g-term" },
        { optionId: "opt-well", groupId: "g-term" },
      ]).isValid
    ).toBe(false);

    expect(
      validateModifierSelections(groups, [
        { optionId: "opt-med", groupId: "g-term" },
        { optionId: "opt-med", groupId: "g-term" },
      ]).isValid
    ).toBe(false);

    const invalid = validateModifierSelections(groups, [
      { optionId: "opt-out", groupId: "g-term" },
      { optionId: "missing", groupId: "g-unknown" },
      { optionId: "missing-opt", groupId: "g-sauce" },
    ]);
    expect(invalid.isValid).toBe(false);
    expect(invalid.errors.length).toBeGreaterThanOrEqual(3);

    expect(
      validateModifierSelections(groups, [
        { optionId: "opt-med", groupId: "g-term" },
        { optionId: "s-hab", groupId: "g-sauce" },
        { optionId: "s-verde", groupId: "g-sauce" },
        { optionId: "s-nota", groupId: "g-sauce" },
      ]).isValid
    ).toBe(false);
  });

  const comboGroups: ComboGroupSpec[] = [
    {
      id: "cg-main",
      name: "Plato fuerte",
      basePriceCents: 10000,
      qtyFree: 1,
      qtyMax: 1,
      isUpsell: false,
      items: [
        {
          id: "ci-burger",
          menuItemId: "item-burger",
          name: "Hamburguesa",
          extraPriceCents: 0,
          taxIds: ["mx_iva_16_incl"],
        },
      ],
    },
    {
      id: "cg-side",
      name: "Guarnición",
      basePriceCents: 3333,
      qtyFree: 1,
      qtyMax: 2,
      isUpsell: false,
      items: [
        {
          id: "ci-fries",
          menuItemId: "item-fries",
          name: "Papas",
          extraPriceCents: 0,
          taxIds: ["mx_iva_16_incl"],
        },
        {
          id: "ci-salad",
          menuItemId: "item-salad",
          name: "Ensalada",
          extraPriceCents: 0,
          taxIds: ["mx_iva_0"],
        },
      ],
    },
    {
      id: "cg-drink",
      name: "Bebida",
      basePriceCents: 3333,
      qtyFree: 1,
      qtyMax: 1,
      isUpsell: false,
      items: [
        {
          id: "ci-water",
          menuItemId: "item-water",
          name: "Agua Natural",
          extraPriceCents: 0,
          taxIds: ["mx_iva_0"],
        },
        {
          id: "ci-soda",
          menuItemId: "item-soda",
          name: "Refresco",
          extraPriceCents: 1500,
          taxIds: ["mx_iva_16_incl", "mx_ieps_8_incl"],
        },
      ],
    },
  ];

  it("splits $0-parent combo proportionally across tax groups and absorbs remainder on last child", () => {
    const priced = priceComboSelections({
      comboParentPriceCents: 10000,
      qty: 1,
      discountBps: 1000,
      groups: [
        { ...comboGroups[0]!, basePriceCents: 1000 },
        { ...comboGroups[1]!, basePriceCents: 1000 },
        { ...comboGroups[2]!, basePriceCents: 1000 },
      ],
      selections: [
        { groupId: "cg-main", comboItemId: "ci-burger", menuItemId: "item-burger" },
        { groupId: "cg-side", comboItemId: "ci-salad", menuItemId: "item-salad" },
        {
          groupId: "cg-drink",
          comboItemId: "ci-soda",
          menuItemId: "item-soda",
          modifierExtrasCents: 500,
        },
      ],
    });

    expect(priced.parentLine.priceUnitCents).toBe(0);
    expect(priced.childLines.map((c) => c.allocatedBaseCents)).toEqual([3333, 3333, 3334]);
    expect(priced.totalAllocatedIncludedCents).toBe(10000);
    expect(priced.childLines[2]?.unitPriceCents).toBe(5334);
  });

  it("bills extra picks beyond qtyFree and rejects invalid combo selections", () => {
    const withExtra = priceComboSelections({
      comboParentPriceCents: 15000,
      qty: 2,
      groups: comboGroups,
      selections: [
        { groupId: "cg-main", comboItemId: "ci-burger", menuItemId: "item-burger" },
        { groupId: "cg-side", comboItemId: "ci-fries", menuItemId: "item-fries" },
        { groupId: "cg-side", comboItemId: "ci-salad", menuItemId: "item-salad" },
        { groupId: "cg-drink", comboItemId: "ci-water", menuItemId: "item-water" },
      ],
    });
    expect(withExtra.childLines[2]?.isIncluded).toBe(false);
    expect(withExtra.childLines[2]?.unitPriceCents).toBe(3333);

    expect(() =>
      priceComboSelections({
        comboParentPriceCents: 10000,
        qty: 1,
        groups: comboGroups,
        selections: [{ groupId: "cg-main", comboItemId: "ci-burger", menuItemId: "wrong-item" }],
      })
    ).toThrow();

    expect(() =>
      priceComboSelections({
        comboParentPriceCents: 10000,
        qty: 1,
        groups: comboGroups,
        selections: [{ groupId: "cg-main", comboItemId: "ci-burger", menuItemId: "item-burger" }],
      })
    ).toThrow();
  });
});
