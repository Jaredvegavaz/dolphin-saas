"use client";

import { Badge, cn, toast } from "@dolphin/ui";
import { formatMxn, type PosModifierGroupDto } from "@/components/pos/types";
import {
  getExcludedOptionIds,
  getMinimumPicks,
  toggleModifierPick,
  type ModifierPicks,
} from "@/lib/modifier-picks";

/** The options of a dish. Inside a combo, dishName says which dish they belong to. */
export function ModifierGroupPicker({
  groups,
  picks,
  onChange,
  dishName,
  groupClassName,
}: {
  groups: readonly PosModifierGroupDto[];
  picks: ModifierPicks;
  onChange: (next: ModifierPicks) => void;
  dishName?: string;
  groupClassName?: string;
}) {
  const excluded = getExcludedOptionIds(groups, picks);

  return groups.map((group) => {
    const chosen = picks[group.id] ?? [];
    const minimum = getMinimumPicks(group);
    return (
      <div
        key={group.id}
        role="group"
        aria-label={dishName ? `${group.name} de ${dishName}` : group.name}
        className={cn("flex flex-col gap-2", groupClassName)}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            {group.name}
            {dishName ? (
              <span className="block text-xs font-normal text-[var(--ink-secondary)]">
                {dishName}
              </span>
            ) : null}
          </span>
          <Badge variant={minimum > 0 ? "warning" : "neutral"}>
            {minimum > 0
              ? `Obligatorio (${minimum})`
              : group.selectionType === "SINGLE"
                ? "Opcional · 1"
                : `Hasta ${group.maxSelect}`}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {group.options.map((opt) => {
            const selected = chosen.includes(opt.id);
            const blocked = !selected && excluded.has(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={blocked}
                aria-pressed={selected}
                onClick={() => {
                  const next = toggleModifierPick(picks, group, opt.id);
                  if (next) onChange(next);
                  else toast.error(`Máximo ${group.maxSelect} opciones en ${group.name}`);
                }}
                className={cn(
                  "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-medium",
                  selected
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                    : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
                  blocked && "cursor-not-allowed opacity-40",
                )}
              >
                <span>{opt.name}</span>
                {opt.priceExtraCents > 0 ? (
                  <span className="tabular-nums opacity-85">+{formatMxn(opt.priceExtraCents)}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  });
}
