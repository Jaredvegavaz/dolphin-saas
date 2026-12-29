import type { PosModifierGroupDto } from "@/components/pos/types";
import type { ModifierSelectionInput } from "@/schemas/pos";

type PickableGroup = Pick<
  PosModifierGroupDto,
  "id" | "name" | "selectionType" | "minSelect" | "maxSelect" | "isRequired" | "options"
>;

/** Chosen option ids by modifier group. */
export type ModifierPicks = Record<string, string[]>;

/** Options of the dishes inside a combo, by combo item id. */
export type ComboModifierPicks = Record<string, ModifierPicks>;

export function getMinimumPicks(group: PickableGroup): number {
  return group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
}

/** Returns the new picks, or null when the group is already full. */
export function toggleModifierPick(
  picks: ModifierPicks,
  group: PickableGroup,
  optionId: string,
): ModifierPicks | null {
  const current = picks[group.id] ?? [];
  if (current.includes(optionId)) {
    return { ...picks, [group.id]: current.filter((id) => id !== optionId) };
  }
  if (group.selectionType === "SINGLE") return { ...picks, [group.id]: [optionId] };
  if (group.maxSelect > 0 && current.length >= group.maxSelect) return null;
  return { ...picks, [group.id]: [...current, optionId] };
}

const FILLER = new Set(["de", "del", "la", "el", "los", "las", "mas", "extra"]);

function readIngredient(name: string): { without: boolean; ingredient: string } | null {
  const words = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/\s+/);
  if (words[0] !== "sin" && words[0] !== "con" && words[0] !== "extra") return null;
  const ingredient = words.slice(1).find((word) => !FILLER.has(word));
  return ingredient ? { without: words[0] === "sin", ingredient } : null;
}

/** "Sin cebolla" and "Con cebolla morada" cannot go together, even if nobody configured it. */
export function areOppositeOptions(a: string, b: string): boolean {
  const first = readIngredient(a);
  const second = readIngredient(b);
  return (
    first !== null &&
    second !== null &&
    first.ingredient === second.ingredient &&
    first.without !== second.without
  );
}

export function getExcludedOptionIds(
  groups: readonly PickableGroup[],
  picks: ModifierPicks,
): Set<string> {
  const options = groups.flatMap((group) => group.options);
  const chosenIds = new Set(Object.values(picks).flat());
  const chosen = options.filter((option) => chosenIds.has(option.id));
  return new Set(
    chosen.flatMap((option) => [
      ...option.excludedOptionIds,
      ...options
        .filter((other) => areOppositeOptions(option.name, other.name))
        .map((other) => other.id),
    ]),
  );
}

export function summarizeModifierPicks(
  groups: readonly PickableGroup[],
  picks: ModifierPicks,
): { selections: ModifierSelectionInput[]; extraCents: number; names: string[] } {
  const chosen = groups.flatMap((group) =>
    group.options
      .filter((opt) => picks[group.id]?.includes(opt.id))
      .map((opt) => ({ group, opt })),
  );
  return {
    selections: chosen.map(({ group, opt }) => ({ groupId: group.id, optionId: opt.id })),
    extraCents: chosen.reduce((sum, { opt }) => sum + opt.priceExtraCents, 0),
    names: chosen.map(({ opt }) => opt.name),
  };
}

/** What still has to be chosen, ready to show to the person, or null. */
export function describeMissingPicks(
  groups: readonly PickableGroup[],
  picks: ModifierPicks,
  dishName?: string,
): string | null {
  const missing = groups.find((group) => (picks[group.id]?.length ?? 0) < getMinimumPicks(group));
  if (!missing) return null;
  return `Elige ${missing.name}${dishName ? ` de ${dishName}` : ""}`;
}
