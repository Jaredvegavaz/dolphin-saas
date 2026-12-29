"use client";

import { Badge, cn, toast } from "@dolphin/ui";
import { formatMxn, type PosComboGroupDto } from "@/components/pos/types";
import { ModifierGroupPicker } from "./ModifierGroupPicker";
import type { useDishPicks } from "./useDishPicks";

/** The dishes of a combo and, once chosen, the options of each one. */
export function ComboGroupPicker({
  groups,
  picks,
  groupClassName,
}: {
  groups: readonly PosComboGroupDto[];
  picks: ReturnType<typeof useDishPicks>;
  groupClassName?: string;
}) {
  return groups.map((group) => (
    <div
      key={group.id}
      role="group"
      aria-label={group.name}
      className={cn("flex flex-col gap-3", groupClassName)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[var(--ink-primary)]">{group.name}</span>
        <Badge variant={group.qtyFree > 0 ? "available" : "neutral"}>
          {group.isUpsell
            ? `Extra (${formatMxn(group.basePriceCents)})`
            : `Incluye ${group.qtyFree} · Máx ${group.qtyMax}`}
        </Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {group.items.map((item) => {
          const selected = picks.comboPicks[group.id]?.includes(item.id) ?? false;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.snoozed}
              aria-pressed={selected}
              onClick={() => {
                if (!picks.toggleComboPick(group, item.id)) {
                  toast.error(`Máximo ${group.qtyMax} en ${group.name}`);
                }
              }}
              className={cn(
                "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-medium",
                selected
                  ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                  : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
                item.snoozed && "cursor-not-allowed line-through opacity-40",
              )}
            >
              <span>{item.name}</span>
              {item.extraPriceCents > 0 ? (
                <span className="tabular-nums">+{formatMxn(item.extraPriceCents)}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {picks.getPickedComboItems(group).map((item) => (
        <ModifierGroupPicker
          key={item.id}
          groups={item.modifierGroups}
          dishName={item.name}
          picks={picks.comboModifierPicks[item.id] ?? {}}
          onChange={(next) =>
            picks.setComboModifierPicks({ ...picks.comboModifierPicks, [item.id]: next })
          }
          groupClassName="border-t border-[var(--border-subtle)] pt-3"
        />
      ))}
    </div>
  ));
}
