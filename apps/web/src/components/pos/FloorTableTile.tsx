"use client";

import { cn } from "@dolphin/ui";
import type { GridCell, PlacedTable } from "./floor-layout";
import { formatElapsedDuration, formatMxn, type FloorPlanTableDto } from "./types";

export interface FloorTableTileProps {
  table: FloorPlanTableDto;
  /** Grid placement. Omit to render a fluid card (phone). */
  placement?: PlacedTable | null;
  /** Three cards side by side on a phone: only the essentials fit. */
  narrow?: boolean;
  /** Where the fluid card goes in its grid. */
  gridCell?: GridCell;
  nowMs: number;
  onSelect: (table: FloorPlanTableDto) => void;
}

/** What the table is doing, in the words staff use. */
function describeTable(table: FloorPlanTableDto, nowMs: number, short: boolean): string {
  if (table.parentTableName) return `Unida a ${table.parentTableName}`;
  if (!table.activeOrderId) return `Libre, ${table.seats === 1 ? "1 lugar" : `${table.seats} lugares`}`;
  const people = table.guestCount === 1 ? "1 persona" : `${table.guestCount} personas`;
  if (!table.openedAtIso) return people;
  const elapsed = formatElapsedDuration(table.openedAtIso, nowMs);
  // On a phone the time goes whole to the next line.
  return short ? elapsed : `${people}, ${elapsed.replaceAll(" ", "\u00a0")}`;
}

/** The one thing that needs someone at this table, most urgent first. */
function describeAlert(table: FloorPlanTableDto): string | null {
  if (table.billRequested) return "Pidió la cuenta";
  if (table.unsentDeltaCount > 0) return `${table.unsentDeltaCount} sin enviar`;
  return table.hasAllergy ? "Alergia" : null;
}

export function FloorTableTile({
  table,
  placement,
  narrow = false,
  gridCell,
  nowMs,
  onSelect,
}: FloorTableTileProps) {
  const isCircle = Boolean(placement) && table.shape === "circle";
  const isOccupied = table.activeOrderId !== null;
  const alert = describeAlert(table);
  const className = cn(
    "flex flex-col gap-0.5 text-left",
    placement ? "p-4" : narrow ? "p-2.5" : "p-3",
    isCircle && "items-center justify-center px-3 text-center",
    isCircle ? "rounded-full" : "rounded-[var(--radius-card)]",
    placement ? "absolute" : "min-h-28 w-full",
    isOccupied ? "bg-[var(--accent-secondary-soft)]" : "bg-[var(--glass-plane-2)]",
    table.billRequested
      ? "shadow-[0_0_0_2px_var(--status-warning)]"
      : "shadow-[var(--surface-line)]",
  );
  const style = placement
    ? { left: placement.x, top: placement.y, width: placement.width, height: placement.height }
    : gridCell
      ? { gridColumn: gridCell.col + 1, gridRow: gridCell.row + 1 }
      : undefined;

  return (
    <button
      type="button"
      onClick={() => onSelect(table)}
      style={style}
      className={cn(
        className,
        "spatial-focus-ring cursor-pointer hover:bg-[var(--accent-primary-soft)]",
      )}
    >
      <span className="max-w-full truncate text-base font-semibold text-[var(--ink-primary)]">
        {table.name}
      </span>
      <span className="text-sm text-[var(--ink-muted)]">{describeTable(table, nowMs, isCircle || narrow)}</span>
      {alert ? (
        <span className="text-sm font-medium text-[var(--status-warning)]">{alert}</span>
      ) : null}
      {isOccupied ? (
        <span
          className={cn(
            "font-semibold tabular-nums text-[var(--ink-primary)]",
            narrow ? "text-base tracking-[-0.02em]" : "text-lg",
            !isCircle && "mt-auto",
          )}
        >
          {formatMxn(table.activeTotalCents)}
        </span>
      ) : null}
    </button>
  );
}
