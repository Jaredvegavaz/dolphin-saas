import type { MenuItemType } from "@dolphin/db";
import {
  formatCentsToInput,
  parsePesosToCents,
  upsertMenuItemSchema,
  type UpsertMenuItemInput,
} from "@/schemas/catalog";
import type { ComboGroupDraft } from "./MenuItemComboEditor";
import type { VariantDraft } from "./MenuItemVariantsAndModifiers";
import type { CatalogMenuItemDto, CatalogTaxDto } from "./types";

export interface MenuItemFormDraft {
  name: string;
  description: string;
  categoryId: string;
  sku: string;
  barcode: string;
  imageUrl: string;
  itemType: MenuItemType;
  basePricePesos: string;
  costPesos: string;
  prepTimeMinutes: string;
  sequence: string;
  hasMedicalAllergyWarning: boolean;
  allergensText: string;
  satClaveProdServ: string;
  satClaveUnidad: string;
  availableInPos: boolean;
  availableInSelfOrder: boolean;
  isFavorite: boolean;
  isActive: boolean;
  taxIds: string[];
  modifierGroupIds: string[];
  variants: VariantDraft[];
  comboGroups: ComboGroupDraft[];
  /** This dish's own kitchen; null follows its category. */
  kitchenStationId: string | null;
}

export const NO_CATEGORY_SENTINEL = "__no_category__";
/** The category typed in the form is created together with the dish. */
export const NEW_CATEGORY_SENTINEL = "__new_category__";

export function createInitialMenuItemDraft(
  item: CatalogMenuItemDto | null,
  taxes: CatalogTaxDto[],
  newItemType: MenuItemType = "CONSUMABLE",
): MenuItemFormDraft {
  if (!item) {
    const defaultIva = taxes.find((t) => t.code === "IVA_16" && t.isActive);
    return {
      name: "",
      description: "",
      categoryId: NO_CATEGORY_SENTINEL,
      sku: "",
      barcode: "",
      imageUrl: "",
      itemType: newItemType,
      basePricePesos: "",
      costPesos: "0.00",
      prepTimeMinutes: "8",
      sequence: "10",
      hasMedicalAllergyWarning: false,
      allergensText: "",
      satClaveProdServ: "90101501",
      satClaveUnidad: "E48",
      availableInPos: true,
      availableInSelfOrder: true,
      isFavorite: false,
      isActive: true,
      taxIds: defaultIva ? [defaultIva.id] : [],
      modifierGroupIds: [],
      variants: [],
      comboGroups: [],
      kitchenStationId: null,
    };
  }

  return {
    kitchenStationId: item.kitchenStationId,
    name: item.name,
    description: item.description ?? "",
    categoryId: item.categoryId ?? NO_CATEGORY_SENTINEL,
    sku: item.sku ?? "",
    barcode: item.barcode ?? "",
    imageUrl: item.imageUrl ?? "",
    itemType: item.itemType,
    basePricePesos: formatCentsToInput(item.basePriceCents),
    costPesos: formatCentsToInput(item.costCents),
    prepTimeMinutes: String(item.prepTimeMinutes),
    sequence: String(item.sequence),
    hasMedicalAllergyWarning: item.hasMedicalAllergyWarning,
    allergensText: item.allergenTags.join(", "),
    satClaveProdServ: item.satClaveProdServ,
    satClaveUnidad: item.satClaveUnidad,
    availableInPos: item.availableInPos,
    availableInSelfOrder: item.availableInSelfOrder,
    isFavorite: item.isFavorite,
    isActive: item.isActive,
    taxIds: [...item.taxIds],
    modifierGroupIds: [...item.modifierGroupIds],
    variants: item.variants.map((v) => ({
      key: v.id,
      id: v.id,
      name: v.name,
      sku: v.sku ?? "",
      barcode: v.barcode ?? "",
      pricePesos: formatCentsToInput(v.priceCents),
      isActive: v.isActive,
    })),
    comboGroups: item.comboGroups.map((grp) => ({
      key: grp.id,
      id: grp.id,
      name: grp.name,
      basePricePesos: formatCentsToInput(grp.basePriceCents),
      qtyFree: String(grp.qtyFree),
      qtyMax: String(grp.qtyMax),
      isUpsell: grp.isUpsell,
      sequence: String(grp.sequence),
      items: grp.items.map((ci) => ({
        key: ci.id,
        itemId: ci.itemId,
        extraPricePesos: formatCentsToInput(ci.extraPriceCents),
      })),
    })),
  };
}

export function buildMenuItemPayload(
  draft: MenuItemFormDraft,
  editing: CatalogMenuItemDto | null,
): { ok: true; data: UpsertMenuItemInput } | { ok: false; errors: Record<string, string>; message: string } {
  const basePriceCents = parsePesosToCents(draft.basePricePesos);
  const costCents = parsePesosToCents(draft.costPesos || "0");
  if (basePriceCents === null) {
    return {
      ok: false,
      errors: { basePriceCents: "Escribe el precio en pesos, por ejemplo 185.00" },
      message: "Escribe el precio del platillo",
    };
  }
  if (costCents === null) {
    return {
      ok: false,
      errors: { costCents: "Ingresa un costo válido en pesos (ej. 52.00)" },
      message: "Revisa el costo estimado en MXN",
    };
  }

  const variants = [];
  for (const v of draft.variants) {
    const priceCents = parsePesosToCents(v.pricePesos);
    if (priceCents === null) {
      return {
        ok: false,
        errors: { variants: `Precio inválido en el tamaño "${v.name || "sin nombre"}"` },
        message: "Revisa los precios de los tamaños",
      };
    }
    variants.push({
      id: v.id,
      name: v.name,
      sku: v.sku || null,
      barcode: v.barcode || null,
      priceCents,
      isActive: v.isActive,
    });
  }

  const comboGroups = [];
  if (draft.itemType === "COMBO") {
    for (const grp of draft.comboGroups) {
      const grpBaseCents = parsePesosToCents(grp.basePricePesos || "0");
      if (grpBaseCents === null) {
        return {
          ok: false,
          errors: { comboGroups: `Valor base inválido en "${grp.name || "grupo"}"` },
          message: "Revisa los montos del combo",
        };
      }
      const items = [];
      for (const ci of grp.items) {
        const extraPriceCents = parsePesosToCents(ci.extraPricePesos || "0");
        if (extraPriceCents === null) {
          return {
            ok: false,
            errors: { comboGroups: `Cargo extra inválido en "${grp.name || "grupo"}"` },
            message: "Revisa los cargos extra del combo",
          };
        }
        items.push({ itemId: ci.itemId, extraPriceCents });
      }
      comboGroups.push({
        id: grp.id,
        name: grp.name,
        basePriceCents: grpBaseCents,
        qtyFree: Number.parseInt(grp.qtyFree, 10) || 0,
        qtyMax: Number.parseInt(grp.qtyMax, 10) || 1,
        isUpsell: grp.isUpsell,
        sequence: Number.parseInt(grp.sequence, 10) || 10,
        items,
      });
    }
  }

  const allergenTags = draft.allergensText
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);

  const parsed = upsertMenuItemSchema.safeParse({
    id: editing?.id,
    name: draft.name,
    description: draft.description || null,
    categoryId: draft.categoryId === NO_CATEGORY_SENTINEL ? null : draft.categoryId,
    sku: draft.sku || null,
    barcode: draft.barcode || null,
    imageUrl: draft.imageUrl || null,
    itemType: draft.itemType,
    basePriceCents,
    costCents,
    prepTimeMinutes: Number.parseInt(draft.prepTimeMinutes, 10) || 0,
    hasMedicalAllergyWarning: draft.hasMedicalAllergyWarning,
    allergenTags,
    availableInPos: draft.availableInPos,
    availableInSelfOrder: draft.availableInSelfOrder,
    isFavorite: draft.isFavorite,
    isActive: draft.isActive,
    sequence: Number.parseInt(draft.sequence, 10) || 10,
    satClaveProdServ: draft.satClaveProdServ,
    satClaveUnidad: draft.satClaveUnidad,
    taxIds: draft.taxIds,
    modifierGroupIds: draft.modifierGroupIds,
    variants,
    comboGroups,
    // Sent only when it changed, so an unrelated edit does not rewrite the assignment.
    ...(draft.kitchenStationId !== (editing?.kitchenStationId ?? null)
      ? { kitchenStationId: draft.kitchenStationId }
      : {}),
  });

  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!errors[key]) errors[key] = issue.message;
    }
    return {
      ok: false,
      errors,
      message: parsed.error.issues[0]?.message ?? "Revisa los datos del platillo",
    };
  }

  return { ok: true, data: parsed.data };
}
