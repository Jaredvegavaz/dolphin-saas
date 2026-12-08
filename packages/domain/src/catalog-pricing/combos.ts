import Decimal from "decimal.js";
import { z } from "zod";
import {
  Cents,
  CentsSchema,
  NonNegativeCentsSchema,
  addCents,
  assertCents,
  assertNonNegativeCents,
  distributeCents,
} from "../money/index";

export const ComboGroupSpecSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  basePriceCents: NonNegativeCentsSchema,
  qtyFree: z.number().int().min(0),
  qtyMax: z.number().int().min(1),
  isUpsell: z.boolean().default(false),
  items: z.array(
    z.object({
      id: z.string().min(1),
      menuItemId: z.string().min(1),
      name: z.string().min(1),
      extraPriceCents: CentsSchema.default(0),
      taxIds: z.array(z.string()).default([]),
    })
  ),
});
export type ComboGroupSpec = z.infer<typeof ComboGroupSpecSchema>;

export interface ComboSelectionInput {
  groupId: string;
  comboItemId: string;
  menuItemId: string;
  modifierExtrasCents?: Cents;
}

export interface PricedComboChildLine {
  groupId: string;
  comboItemId: string;
  menuItemId: string;
  name: string;
  isIncluded: boolean;
  allocatedBaseCents: Cents;
  extraPriceCents: Cents;
  modifierExtrasCents: Cents;
  unitPriceCents: Cents;
  qty: Decimal.Value;
  discountBps: number;
  taxIds: string[];
}

export interface PricedComboResult {
  parentLine: {
    priceUnitCents: 0;
    qty: Decimal.Value;
    discountBps: number;
  };
  childLines: PricedComboChildLine[];
  totalAllocatedIncludedCents: Cents;
}

/**
 * Splits a combo's `comboParentPriceCents` proportionally across its included
 * child lines weighted by `ComboGroup.basePriceCents`, leaving parent price at
 * `$0` and absorbing any rounding remainder cent on the last included child.
 */
export function priceComboSelections(params: {
  comboParentPriceCents: Cents;
  qty: Decimal.Value;
  discountBps?: number;
  groups: readonly ComboGroupSpec[];
  selections: readonly ComboSelectionInput[];
}): PricedComboResult {
  const parentPrice = assertNonNegativeCents(params.comboParentPriceCents, "comboParentPriceCents");
  const qty = new Decimal(params.qty);
  if (qty.lte(0)) {
    throw new Error("La cantidad del combo debe ser mayor a 0");
  }
  const discountBps = params.discountBps ?? 0;
  if (!Number.isSafeInteger(discountBps) || discountBps < 0 || discountBps > 10000) {
    throw new Error(`Invalid combo discountBps: ${discountBps}`);
  }

  const groupMap = new Map(params.groups.map((g) => [g.id, g]));
  const countByGroup = new Map<string, number>();

  interface PendingPick {
    group: ComboGroupSpec;
    comboItem: ComboGroupSpec["items"][number];
    isIncluded: boolean;
    modifierExtrasCents: Cents;
  }

  const picks: PendingPick[] = [];

  for (const sel of params.selections) {
    const group = groupMap.get(sel.groupId);
    if (!group) {
      throw new Error(`Grupo de combo inválido: "${sel.groupId}"`);
    }
    const comboItem = group.items.find((it) => it.id === sel.comboItemId);
    if (!comboItem || comboItem.menuItemId !== sel.menuItemId) {
      throw new Error(
        `El producto "${sel.menuItemId}" no corresponde al comboItem "${sel.comboItemId}" en "${group.name}".`
      );
    }

    const usedCount = countByGroup.get(group.id) ?? 0;
    if (usedCount + 1 > group.qtyMax) {
      throw new Error(`El grupo "${group.name}" excede el máximo de ${group.qtyMax} selección(es).`);
    }
    countByGroup.set(group.id, usedCount + 1);

    const isIncluded = !group.isUpsell && usedCount < group.qtyFree;
    picks.push({
      group,
      comboItem,
      isIncluded,
      modifierExtrasCents: assertCents(sel.modifierExtrasCents ?? 0, "modifierExtrasCents"),
    });
  }

  for (const group of params.groups) {
    if (!group.isUpsell && group.qtyFree > 0) {
      const selectedCount = countByGroup.get(group.id) ?? 0;
      if (selectedCount < group.qtyFree) {
        throw new Error(
          `El grupo "${group.name}" requiere al menos ${group.qtyFree} selección(es) incluida(s).`
        );
      }
    }
  }

  const includedIndices: number[] = [];
  const includedWeights: number[] = [];
  for (let i = 0; i < picks.length; i++) {
    const pick = picks[i]!;
    if (pick.isIncluded) {
      includedIndices.push(i);
      includedWeights.push(pick.group.basePriceCents);
    }
  }

  const allocatedByPickIndex = new Map<number, Cents>();
  if (includedIndices.length > 0) {
    const splits = distributeCents(parentPrice, includedWeights, "last");
    for (let j = 0; j < includedIndices.length; j++) {
      allocatedByPickIndex.set(includedIndices[j]!, splits[j] ?? 0);
    }
  }

  const childLines: PricedComboChildLine[] = picks.map((pick, idx) => {
    const allocatedBaseCents = pick.isIncluded
      ? (allocatedByPickIndex.get(idx) ?? 0)
      : pick.group.basePriceCents;
    const unitPriceCents = addCents(
      allocatedBaseCents,
      pick.comboItem.extraPriceCents,
      pick.modifierExtrasCents
    );

    return {
      groupId: pick.group.id,
      comboItemId: pick.comboItem.id,
      menuItemId: pick.comboItem.menuItemId,
      name: pick.comboItem.name,
      isIncluded: pick.isIncluded,
      allocatedBaseCents,
      extraPriceCents: pick.comboItem.extraPriceCents,
      modifierExtrasCents: pick.modifierExtrasCents,
      unitPriceCents,
      qty: qty.toString(),
      discountBps,
      taxIds: [...pick.comboItem.taxIds],
    };
  });

  const totalAllocatedIncludedCents = childLines
    .filter((c) => c.isIncluded)
    .reduce((sum, c) => sum + c.allocatedBaseCents, 0);

  return {
    parentLine: {
      priceUnitCents: 0,
      qty: qty.toString(),
      discountBps,
    },
    childLines,
    totalAllocatedIncludedCents,
  };
}
