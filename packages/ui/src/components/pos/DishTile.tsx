"use client";

import { cn } from "../../lib/cn";

export interface DishTileProps {
  name: string;
  price: string;
  /** Pieces already in the open order; a tile with any is outlined. */
  quantity?: number;
  /** Short second line, such as "3 opciones". */
  note?: string;
  /** What it contains, for the question every allergic customer asks. */
  allergens?: readonly string[];
  soldOut?: boolean;
  soldOutLabel?: string;
  disabled?: boolean;
  onSelect: () => void;
  className?: string;
}

/** Dish button of the sales screen: the whole tile adds the dish, so it can be hit without aiming. */
export function DishTile({
  name,
  price,
  quantity = 0,
  note,
  allergens = [],
  soldOut = false,
  soldOutLabel = "Agotado",
  disabled = false,
  onSelect,
  className,
}: DishTileProps) {
  const isUnavailable = soldOut || disabled;
  return (
    <button
      type="button"
      disabled={isUnavailable}
      onClick={onSelect}
      data-snoozed={soldOut ? "true" : undefined}
      className={cn(
        "spatial-focus-ring flex min-h-29 w-full flex-col justify-between gap-3 rounded-[var(--radius-card)] p-3.5 text-left select-none",
        "transition-[background-color,box-shadow] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
        soldOut
          ? "cursor-not-allowed bg-[var(--surface-muted)] shadow-[var(--surface-line)]"
          : quantity > 0
            ? "bg-[var(--glass-plane-2)] shadow-[0_0_0_2px_var(--accent-primary)]"
            : "bg-[var(--glass-plane-2)] shadow-[var(--surface-line)]",
        !isUnavailable && "cursor-pointer hover:bg-[var(--surface-subtle)] active:bg-[var(--accent-primary-soft)]",
        className,
      )}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <span
          className={cn(
            "line-clamp-3 min-w-0 text-base font-medium leading-snug break-words",
            soldOut ? "text-[var(--ink-muted)]" : "text-[var(--ink-primary)]",
          )}
        >
          {name}
        </span>
        {quantity > 0 ? (
          <span className="tabular-nums inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-[var(--radius-tag)] bg-[var(--accent-primary)] px-1.5 text-sm font-semibold text-[var(--accent-primary-foreground)]">
            {quantity}
            <span className="sr-only"> en la cuenta</span>
          </span>
        ) : null}
      </span>
      {soldOut ? (
        <span className="text-sm font-medium text-[var(--status-danger)]">{soldOutLabel}</span>
      ) : (
        <span className="flex w-full flex-col text-[var(--ink-muted)]">
          {allergens.length > 0 ? (
            <span className="line-clamp-2 text-xs leading-snug">Alérgenos: {allergens.join(", ")}</span>
          ) : null}
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="tabular-nums text-base">{price}</span>
            {note ? <span className="text-xs">{note}</span> : null}
          </span>
        </span>
      )}
    </button>
  );
}
