import { describe, expect, it } from "vitest";
import {
  formatCentsToInput,
  IMAGE_URL_MAX_BYTES,
  parsePesosToCents,
  snoozeItemSchema,
  unsnoozeItemSchema,
  upsertCategorySchema,
  upsertMenuItemSchema,
  upsertModifierGroupSchema,
  upsertPricelistSchema,
  upsertTaxSchema,
} from "../catalog";

describe("catalog money and image helpers", () => {
  it("converts MXN pesos deterministically to integer cents", () => {
    expect(parsePesosToCents("185")).toBe(18500);
    expect(parsePesosToCents("19.99")).toBe(1999);
    expect(parsePesosToCents("$1,250.5")).toBe(125050);
    expect(parsePesosToCents("0")).toBe(0);
    expect(parsePesosToCents("-10")).toBeNull();
    expect(parsePesosToCents("12.345")).toBeNull();
    expect(parsePesosToCents("abc")).toBeNull();
    expect(formatCentsToInput(24550)).toBe("245.50");
  });

  it("validates imageUrl as https:// or /... and blocks oversized base64 > 8KB", () => {
    const valid = upsertMenuItemSchema.safeParse({
      name: "Taco al pastor",
      basePriceCents: 3500,
      imageUrl: "https://cdn.dolphin.mx/dishes/taco.webp",
    });
    expect(valid.success).toBe(true);

    const localPath = upsertMenuItemSchema.safeParse({
      name: "Taco al pastor",
      basePriceCents: 3500,
      imageUrl: "/images/taco.jpg",
    });
    expect(localPath.success).toBe(true);

    const httpRejected = upsertMenuItemSchema.safeParse({
      name: "Taco al pastor",
      basePriceCents: 3500,
      imageUrl: "http://cdn.dolphin.mx/taco.jpg",
    });
    expect(httpRejected.success).toBe(false);

    const protocolRelativeRejected = upsertMenuItemSchema.safeParse({
      name: "Taco al pastor",
      basePriceCents: 3500,
      imageUrl: "//evil.example/taco.jpg",
    });
    expect(protocolRelativeRejected.success).toBe(false);

    const oversizedBase64 = `data:image/png;base64,${"A".repeat(IMAGE_URL_MAX_BYTES + 128)}`;
    const base64Rejected = upsertMenuItemSchema.safeParse({
      name: "Taco al pastor",
      basePriceCents: 3500,
      imageUrl: oversizedBase64,
    });
    expect(base64Rejected.success).toBe(false);
  });
});

describe("upsertMenuItemSchema", () => {
  it("accepts a complete dish with SAT codes, allergens, taxes, modifiers and variants", () => {
    const parsed = upsertMenuItemSchema.parse({
      name: "Aguachile Verde",
      itemType: "CONSUMABLE",
      basePriceCents: 29500,
      costCents: 10500,
      prepTimeMinutes: 10,
      hasMedicalAllergyWarning: true,
      allergenTags: ["mariscos", "apio"],
      satClaveProdServ: "90101501",
      satClaveUnidad: "e48",
      taxIds: ["tax_iva16"],
      modifierGroupIds: ["mod_spice"],
      variants: [
        { name: "Media Orden", priceCents: 19500, isActive: true },
        { name: "Orden Completa", priceCents: 29500, isActive: true },
      ],
    });
    expect(parsed.satClaveUnidad).toBe("E48");
    expect(parsed.variants).toHaveLength(2);
  });

  it("enforces combo groups on COMBO items and blocks self-inclusion", () => {
    const emptyCombo = upsertMenuItemSchema.safeParse({
      name: "Combo Ejecutivo",
      itemType: "COMBO",
      basePriceCents: 25000,
      comboGroups: [],
    });
    expect(emptyCombo.success).toBe(false);

    const selfReferential = upsertMenuItemSchema.safeParse({
      id: "item_combo_1",
      name: "Combo Ejecutivo",
      itemType: "COMBO",
      basePriceCents: 25000,
      comboGroups: [
        {
          name: "Plato fuerte",
          basePriceCents: 18000,
          qtyFree: 1,
          qtyMax: 1,
          items: [{ itemId: "item_combo_1", extraPriceCents: 0 }],
        },
      ],
    });
    expect(selfReferential.success).toBe(false);

    const validCombo = upsertMenuItemSchema.safeParse({
      id: "item_combo_1",
      name: "Combo Ejecutivo",
      itemType: "COMBO",
      basePriceCents: 25000,
      comboGroups: [
        {
          name: "Plato fuerte",
          basePriceCents: 18000,
          qtyFree: 1,
          qtyMax: 2,
          isUpsell: false,
          sequence: 10,
          items: [{ itemId: "item_taco_1", extraPriceCents: 2500 }],
        },
      ],
    });
    expect(validCombo.success).toBe(true);
  });

  it("rejects duplicate variant names and invalid SAT codes", () => {
    const dupVariants = upsertMenuItemSchema.safeParse({
      name: "Horchata",
      basePriceCents: 6500,
      variants: [
        { name: "Vaso", priceCents: 6500 },
        { name: "vaso", priceCents: 7500 },
      ],
    });
    expect(dupVariants.success).toBe(false);

    const badSat = upsertMenuItemSchema.safeParse({
      name: "Horchata",
      basePriceCents: 6500,
      satClaveProdServ: "123",
    });
    expect(badSat.success).toBe(false);
  });
});

describe("snooze, category, modifier, tax & pricelist schemas", () => {
  it("validates 86'd snooze durations and clear schema", () => {
    expect(
      snoozeItemSchema.safeParse({
        menuItemId: "item_1",
        duration: "2h",
        reason: "Se terminó el aguacate",
      }).success,
    ).toBe(true);

    expect(
      snoozeItemSchema.safeParse({
        menuItemId: "item_1",
        duration: "end_of_day",
      }).success,
    ).toBe(true);

    expect(unsnoozeItemSchema.safeParse({ menuItemId: "item_1" }).success).toBe(true);
  });

  it("validates category daypart range and prevents self-parenting", () => {
    expect(
      upsertCategorySchema.safeParse({
        name: "Desayunos",
        availableFromHour: 7,
        availableUntilHour: 13,
        defaultCourseTemplateId: "course_1",
      }).success,
    ).toBe(true);

    expect(
      upsertCategorySchema.safeParse({
        name: "Desayunos",
        availableFromHour: 14,
        availableUntilHour: 12,
      }).success,
    ).toBe(false);

    expect(
      upsertCategorySchema.safeParse({
        id: "cat_1",
        name: "Desayunos",
        parentId: "cat_1",
      }).success,
    ).toBe(false);
  });

  it("validates modifier group cardinality and option exclusions", () => {
    expect(
      upsertModifierGroupSchema.safeParse({
        name: "Término",
        selectionType: "SINGLE",
        minSelect: 1,
        maxSelect: 1,
        isRequired: true,
        options: [
          { clientKey: "k1", name: "Medio", priceExtraCents: 0, excludedKeys: [] },
          { clientKey: "k2", name: "Bien cocido", priceExtraCents: 0, excludedKeys: ["k1"] },
        ],
      }).success,
    ).toBe(true);

    expect(
      upsertModifierGroupSchema.safeParse({
        name: "Inválido SINGLE",
        selectionType: "SINGLE",
        minSelect: 1,
        maxSelect: 2,
        isRequired: true,
        options: [{ clientKey: "k1", name: "Único", priceExtraCents: 0, excludedKeys: [] }],
      }).success,
    ).toBe(false);

    expect(
      upsertModifierGroupSchema.safeParse({
        name: "Autoexclusión",
        selectionType: "MULTI",
        minSelect: 0,
        maxSelect: 2,
        isRequired: false,
        options: [{ clientKey: "k1", name: "Con sal", priceExtraCents: 0, excludedKeys: ["k1"] }],
      }).success,
    ).toBe(false);
  });

  it("validates cascading IEPS tax and time-bounded pricelist rules", () => {
    const ieps = upsertTaxSchema.safeParse({
      code: "ieps_8",
      name: "IEPS 8%",
      receiptLabel: "IEPS 8%",
      taxCategory: "IEPS",
      rateBps: 800,
      priceInclude: true,
      includeBaseAmount: true,
      isBaseAffected: false,
      sequence: 10,
      satTaxCode: "003",
      satFactorType: "TASA",
    });
    expect(ieps.success).toBe(true);
    if (ieps.success) {
      expect(ieps.data.code).toBe("IEPS_8");
    }

    expect(
      upsertPricelistSchema.safeParse({
        name: "Happy Hour",
        rules: [
          {
            scope: "CATEGORY",
            targetId: "cat_drinks",
            minQty: 1,
            startsAt: "2026-12-08T17:00",
            endsAt: "2026-12-08T20:00",
            computeType: "PERCENT_DISCOUNT",
            discountBps: 2000,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      upsertPricelistSchema.safeParse({
        name: "Regla inválida sin target",
        rules: [
          {
            scope: "ITEM",
            minQty: 1,
            computeType: "FIXED",
            fixedPriceCents: 5000,
          },
        ],
      }).success,
    ).toBe(false);
  });
});
