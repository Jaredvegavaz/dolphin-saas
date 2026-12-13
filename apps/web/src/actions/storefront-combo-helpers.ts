import { createId, Prisma, type TaxCategory, type TenantTxClient } from "@dolphin/db";
import {
  priceComboSelections,
  validateModifierSelections,
  type ComboGroupSpec,
  type ModifierGroupRule,
  type TaxDefinition,
} from "@dolphin/domain";
import type { StorefrontCartItemInput } from "@/schemas/storefront";
import { mapDbTaxToDefinition } from "./pos-pricing-engine";

export interface PreparedOrderLine {
  clientLineUuid: string;
  menuItemId: string;
  variantId: string | null;
  comboParentLocalKey: string | null;
  localKey: string;
  categoryId: string | null;
  productNameSnapshot: string;
  qty: number;
  unitPriceCents: number;
  modifierExtraCents: number;
  modifiersSnapshotJson: Prisma.InputJsonValue | typeof Prisma.JsonNull;
  modifiersText: string | null;
  kitchenNote: string | null;
  customerNote: string | null;
  hasMedicalAllergyWarning: boolean;
  isZeroComboParent: boolean;
  rawTaxes: TaxDefinition[];
}

export interface ComboSourceMenuItem {
  id: string;
  name: string;
  categoryId: string | null;
  hasMedicalAllergyWarning: boolean;
  comboGroups: Array<{
    id: string;
    name: string;
    basePriceCents: number;
    qtyFree: number;
    qtyMax: number;
    isUpsell: boolean;
    items: Array<{
      id: string;
      itemId: string;
      extraPriceCents: number;
      item: {
        name: string;
        categoryId: string | null;
        hasMedicalAllergyWarning: boolean;
        taxes: Array<{
          tax: {
            id: string;
            name: string;
            receiptLabel: string;
            taxCategory: TaxCategory;
            rateBps: number;
            priceInclude: boolean;
            includeBaseAmount: boolean;
            isBaseAffected: boolean;
            sequence: number;
            isActive: boolean;
          };
        }>;
        modifierGroups: Array<{
          modifierGroup: {
            id: string;
            name: string;
            selectionType: "SINGLE" | "MULTI";
            minSelect: number;
            maxSelect: number;
            isRequired: boolean;
            options: Array<{
              id: string;
              name: string;
              priceExtraCents: number;
              isActive: boolean;
              excludedOptionIds: string[];
            }>;
          };
        }>;
      };
    }>;
  }>;
}

export function prepareComboOrderLines(params: {
  menuItem: ComboSourceMenuItem;
  comboParentPriceCents: number;
  lineInput: StorefrontCartItemInput;
  snoozedSet: ReadonlySet<string>;
}): { ok: true; lines: PreparedOrderLine[] } | { ok: false; error: string } {
  const { menuItem, comboParentPriceCents, lineInput, snoozedSet } = params;

  for (const sel of lineInput.comboSelections) {
    if (snoozedSet.has(sel.menuItemId)) {
      return {
        ok: false,
        error: "Uno de los complementos seleccionados en el combo está agotado",
      };
    }
  }

  const comboGroupSpecs: ComboGroupSpec[] = menuItem.comboGroups.map((cg) => ({
    id: cg.id,
    name: cg.name,
    basePriceCents: cg.basePriceCents,
    qtyFree: cg.qtyFree,
    qtyMax: cg.qtyMax,
    isUpsell: cg.isUpsell,
    items: cg.items.map((ci) => ({
      id: ci.id,
      menuItemId: ci.itemId,
      name: ci.item.name,
      extraPriceCents: ci.extraPriceCents,
      taxIds: [],
    })),
  }));

  const childItemMap = new Map<
    string,
    ComboSourceMenuItem["comboGroups"][number]["items"][number]["item"]
  >();
  for (const cg of menuItem.comboGroups) {
    for (const ci of cg.items) {
      childItemMap.set(ci.itemId, ci.item);
    }
  }

  const validatedInputs = [];
  const modsByIdx = new Map<
    number,
    ReturnType<typeof validateModifierSelections>["validatedModifiers"]
  >();

  for (let i = 0; i < lineInput.comboSelections.length; i++) {
    const sel = lineInput.comboSelections[i]!;
    const childItem = childItemMap.get(sel.menuItemId);
    const rules: ModifierGroupRule[] = (childItem?.modifierGroups ?? []).map(
      (l) => ({
        id: l.modifierGroup.id,
        name: l.modifierGroup.name,
        selectionType: l.modifierGroup.selectionType,
        minSelection: l.modifierGroup.minSelect,
        maxSelection: l.modifierGroup.maxSelect,
        isRequired: l.modifierGroup.isRequired,
        options: l.modifierGroup.options.map((o) => ({
          id: o.id,
          name: o.name,
          priceExtraCents: o.priceExtraCents,
          isAvailable: o.isActive,
          excludedOptionIds: o.excludedOptionIds,
        })),
      }),
    );

    const modRes = validateModifierSelections(rules, sel.selectedModifiers);
    if (!modRes.isValid) {
      return {
        ok: false,
        error: modRes.errors[0] ?? "Modificadores de combo inválidos",
      };
    }
    modsByIdx.set(i, modRes.validatedModifiers);
    validatedInputs.push({
      groupId: sel.groupId,
      comboItemId: sel.comboItemId,
      menuItemId: sel.menuItemId,
      modifierExtrasCents: modRes.totalExtraCents,
    });
  }

  let pricedCombo;
  try {
    pricedCombo = priceComboSelections({
      comboParentPriceCents,
      qty: lineInput.qty,
      discountBps: 0,
      groups: comboGroupSpecs,
      selections: validatedInputs,
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Combo inválido",
    };
  }

  const parentKey = lineInput.clientLineUuid;
  const result: PreparedOrderLine[] = [
    {
      clientLineUuid: lineInput.clientLineUuid,
      menuItemId: menuItem.id,
      variantId: null,
      comboParentLocalKey: null,
      localKey: parentKey,
      categoryId: menuItem.categoryId,
      productNameSnapshot: menuItem.name,
      qty: lineInput.qty,
      unitPriceCents: 0,
      modifierExtraCents: 0,
      modifiersSnapshotJson: Prisma.JsonNull,
      modifiersText: null,
      kitchenNote: lineInput.kitchenNote ?? null,
      customerNote: lineInput.customerNote ?? null,
      hasMedicalAllergyWarning: menuItem.hasMedicalAllergyWarning,
      isZeroComboParent: true,
      rawTaxes: [],
    },
  ];

  for (let i = 0; i < pricedCombo.childLines.length; i++) {
    const child = pricedCombo.childLines[i]!;
    const childItem = childItemMap.get(child.menuItemId);
    const mods = modsByIdx.get(i) ?? [];
    result.push({
      clientLineUuid: createId(),
      menuItemId: child.menuItemId,
      variantId: null,
      comboParentLocalKey: parentKey,
      localKey: `${parentKey}::child::${i}`,
      categoryId: childItem?.categoryId ?? menuItem.categoryId,
      productNameSnapshot: child.name,
      qty: lineInput.qty,
      unitPriceCents: child.allocatedBaseCents + child.extraPriceCents,
      modifierExtraCents: child.modifierExtrasCents,
      modifiersSnapshotJson:
        mods.length > 0
          ? (mods as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      modifiersText: mods.length > 0 ? mods.map((m) => m.name).join(", ") : null,
      kitchenNote: null,
      customerNote: null,
      hasMedicalAllergyWarning: Boolean(childItem?.hasMedicalAllergyWarning),
      isZeroComboParent: false,
      rawTaxes: (childItem?.taxes ?? [])
        .filter((mt) => mt.tax.isActive)
        .map((mt) => mapDbTaxToDefinition(mt.tax)),
    });
  }

  return { ok: true, lines: result };
}

export type { TenantTxClient };
