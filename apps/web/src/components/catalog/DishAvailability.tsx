"use client";

import { Button } from "@dolphin/ui";
import { formatSnoozeRemaining } from "./catalog-utils";
import type { CatalogMenuItemDto } from "./types";

export interface DishAvailabilityHandlers {
  timezone: string;
  busy: boolean;
  onSnooze: (item: CatalogMenuItemDto) => void;
  onUnsnooze: (item: CatalogMenuItemDto) => void;
  onActivate: (item: CatalogMenuItemDto) => void;
}

/** Whether the dish can be sold right now, and the one button that changes it. */
export function DishAvailability({
  item,
  timezone,
  busy,
  onSnooze,
  onUnsnooze,
  onActivate,
}: DishAvailabilityHandlers & { item: CatalogMenuItemDto }) {
  const { activeSnooze } = item;
  const state = !item.isActive
    ? { label: "Fuera del menú", button: "Volver a venderlo", run: onActivate }
    : activeSnooze
      ? {
          label: `Agotado, ${formatSnoozeRemaining(activeSnooze.endsAt, timezone).toLowerCase()}`,
          button: "Ya hay",
          run: onUnsnooze,
        }
      : { label: "Hay disponible", button: "Se agotó", run: onSnooze };

  return (
    <div className="flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] py-1.5 pr-1.5 pl-3.5">
      <span className="text-sm font-medium text-[var(--ink-primary)]">{state.label}</span>
      <Button
        type="button"
        variant={item.isActive && !activeSnooze ? "glass" : "brand"}
        size="sm"
        loading={busy}
        onClick={() => state.run(item)}
      >
        {state.button}
      </Button>
    </div>
  );
}
