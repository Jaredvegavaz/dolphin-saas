import { createId, Prisma, type TenantTxClient } from "@dolphin/db";
import {
  priceComboSelections,
  validateModifierSelections,
  type ComboGroupSpec,
  type ModifierGroupRule,
} from "@dolphin/domain";
import type { TenantSessionContext } from "@/lib/session";
import type { AddOrderItemInput } from "@/schemas/pos";

export interface ComboCatalogMenuItem {
  id: string;
  name: string;
  basePriceCents: number;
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

export async function insertComboOrderLines(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    orderId: string;
    menuItem: ComboCatalogMenuItem;
    comboParentPriceCents: number;
    targetCourseId: string | null;
    input: AddOrderItemInput;
    snoozedSet: ReadonlySet<string>;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const sel of params.input.comboSelections) {
    if (params.snoozedSet.has(sel.menuItemId)) {
      return {
        ok: false,
        error: "Uno de los componentes elegidos en el combo está agotado",
      };
    }
  }

  const comboGroupSpecs: ComboGroupSpec[] = params.menuItem.comboGroups.map((cg) => ({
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

  const childRulesMap = new Map<string, ModifierGroupRule[]>();
  for (const cg of params.menuItem.comboGroups) {
    for (const ci of cg.items) {
      childRulesMap.set(
        ci.itemId,
        ci.item.modifierGroups.map((l) => ({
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
        })),
      );
    }
  }

  const validatedInputs = [];
  const modsByIdx = new Map<
    number,
    ReturnType<typeof validateModifierSelections>["validatedModifiers"]
  >();

  for (let i = 0; i < params.input.comboSelections.length; i++) {
    const sel = params.input.comboSelections[i]!;
    const rules = childRulesMap.get(sel.menuItemId) ?? [];
    const modRes = validateModifierSelections(rules, sel.selectedModifiers);
    if (!modRes.isValid) {
      return { ok: false, error: modRes.errors[0] ?? "Modificadores de combo inválidos" };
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
      comboParentPriceCents: params.comboParentPriceCents,
      qty: params.input.qty,
      discountBps: params.input.discountBps,
      groups: comboGroupSpecs,
      selections: validatedInputs,
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Configuración de combo inválida",
    };
  }

  const parentLine = await tx.posOrderLine.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      orderId: params.orderId,
      uuid: params.input.clientUuid ?? createId(),
      menuItemId: params.menuItem.id,
      orderCourseId: params.targetCourseId,
      productNameSnapshot: params.menuItem.name,
      qty: params.input.qty,
      unitPriceCents: 0,
      modifierExtraCents: 0,
      discountBps: params.input.discountBps,
      subtotalExclCents: 0,
      taxCents: 0,
      subtotalInclCents: 0,
      taxSnapshotJson: [],
      kitchenNote: params.input.kitchenNote ?? null,
      customerNote: params.input.customerNote ?? null,
    },
  });

  for (let i = 0; i < pricedCombo.childLines.length; i++) {
    const child = pricedCombo.childLines[i]!;
    const mods = modsByIdx.get(i) ?? [];
    await tx.posOrderLine.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        orderId: params.orderId,
        uuid: createId(),
        menuItemId: child.menuItemId,
        orderCourseId: params.targetCourseId,
        comboParentLineId: parentLine.id,
        productNameSnapshot: child.name,
        qty: params.input.qty,
        unitPriceCents: child.allocatedBaseCents + child.extraPriceCents,
        modifierExtraCents: child.modifierExtrasCents,
        discountBps: params.input.discountBps,
        subtotalExclCents: 0,
        taxCents: 0,
        subtotalInclCents: 0,
        taxSnapshotJson: [],
        modifiersSnapshotJson:
          mods.length > 0 ? (mods as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });
  }

  return { ok: true };
}
