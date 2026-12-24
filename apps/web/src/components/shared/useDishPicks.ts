"use client";

import { useState } from "react";
import type { PosComboGroupDto, PosModifierGroupDto } from "@/components/pos/types";
import {
  describeMissingPicks,
  summarizeModifierPicks,
  type ComboModifierPicks,
  type ModifierPicks,
} from "@/lib/modifier-picks";
import type { ComboSelectionInput } from "@/schemas/pos";

interface PickableDish {
  modifierGroups: PosModifierGroupDto[];
  comboGroups: PosComboGroupDto[];
}

/** Options and combo dishes being chosen, shared by Vender, Meseros and the public menu. */
export function useDishPicks() {
  const [modifierPicks, setModifierPicks] = useState<ModifierPicks>({});
  const [comboPicks, setComboPicks] = useState<Record<string, string[]>>({});
  const [comboModifierPicks, setComboModifierPicks] = useState<ComboModifierPicks>({});

  function reset() {
    setModifierPicks({});
    setComboPicks({});
    setComboModifierPicks({});
  }

  /** False when the group already has all it allows. */
  function toggleComboPick(group: PosComboGroupDto, comboItemId: string): boolean {
    const current = comboPicks[group.id] ?? [];
    let next: string[];
    if (current.includes(comboItemId)) next = current.filter((id) => id !== comboItemId);
    else if (group.qtyMax === 1) next = [comboItemId];
    else if (current.length >= group.qtyMax) return false;
    else next = [...current, comboItemId];
    setComboPicks({ ...comboPicks, [group.id]: next });
    return true;
  }

  function getPickedComboItems(group: PosComboGroupDto) {
    return (comboPicks[group.id] ?? []).flatMap((id) =>
      group.items.filter((item) => item.id === id && !item.snoozed),
    );
  }

  function summarize(dish: PickableDish) {
    const own = summarizeModifierPicks(dish.modifierGroups, modifierPicks);
    let extraCents = own.extraCents;
    let missing = describeMissingPicks(dish.modifierGroups, modifierPicks);
    const names = [...own.names];
    const comboSelections: ComboSelectionInput[] = [];

    for (const group of dish.comboGroups) {
      const items = getPickedComboItems(group);
      if (!group.isUpsell && items.length < group.qtyFree) missing ??= `Falta: ${group.name}`;
      items.forEach((item, index) => {
        const picks = comboModifierPicks[item.id] ?? {};
        const options = summarizeModifierPicks(item.modifierGroups, picks);
        const isIncluded = !group.isUpsell && index < group.qtyFree;
        extraCents +=
          (isIncluded ? 0 : group.basePriceCents) + item.extraPriceCents + options.extraCents;
        names.push(
          options.names.length > 0 ? `${item.name} (${options.names.join(", ")})` : item.name,
        );
        missing ??= describeMissingPicks(item.modifierGroups, picks, item.name);
        comboSelections.push({
          groupId: group.id,
          comboItemId: item.id,
          menuItemId: item.itemId,
          selectedModifiers: options.selections,
        });
      });
    }

    return { selectedModifiers: own.selections, comboSelections, extraCents, names, missing };
  }

  return {
    modifierPicks,
    setModifierPicks,
    comboPicks,
    toggleComboPick,
    getPickedComboItems,
    comboModifierPicks,
    setComboModifierPicks,
    summarize,
    reset,
  };
}
