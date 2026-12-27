"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { cn } from "@dolphin/ui";
import type { PlacedTable } from "./floor-layout";
import { formatElapsedDuration, formatMxn, type FloorPlanTableDto } from "./types";

export interface FloorTableTileProps {
  table: FloorPlanTableDto;
  /** Grid placement. Omit to render a fluid card (phone list). */
  placement?: PlacedTable | null;
  editMode: boolean;
  nowMs: number;
  onSelect: (table: FloorPlanTableDto) => void;
  /** Moves the table by whole grid cells (edit mode). */
  onMove: (table: FloorPlanTableDto, dCol: number, dRow: number) => void;
}

/** What the table is doing, in the words staff use. */
function describeTable(table: FloorPlanTableDto, nowMs: number, short: boolean): string {
  if (table.parentTableName) return `Unida a ${table.parentTableName}`;
  if (!table.activeOrderId) return `Libre, ${table.seats} lugares`;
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

const MOVE_BUTTON =
  "spatial-focus-ring absolute z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-tag)] text-[var(--ink-secondary)] hover:bg-[var(--accent-secondary-soft)] hover:text-[var(--accent-secondary)]";

/** Edit mode: a compass around the name that moves the table one grid cell at a time. */
function MoveCross({
  table,
  onMove,
}: Pick<FloorTableTileProps, "table" | "onMove">): ReactNode {
  const buttons: Array<{ label: string; icon: ReactNode; className: string; d: [number, number] }> = [
    { label: "arriba", icon: <ArrowUp className="h-4 w-4" aria-hidden="true" />, className: "left-1/2 top-1.5 -translate-x-1/2", d: [0, -1] },
    { label: "abajo", icon: <ArrowDown className="h-4 w-4" aria-hidden="true" />, className: "bottom-1.5 left-1/2 -translate-x-1/2", d: [0, 1] },
    { label: "izquierda", icon: <ArrowLeft className="h-4 w-4" aria-hidden="true" />, className: "left-1.5 top-1/2 -translate-y-1/2", d: [-1, 0] },
    { label: "derecha", icon: <ArrowRight className="h-4 w-4" aria-hidden="true" />, className: "right-1.5 top-1/2 -translate-y-1/2", d: [1, 0] },
  ];
  return (
    <>
      {buttons.map((b) => (
        <button
          key={b.label}
          type="button"
          aria-label={`Mover ${table.name} a la ${b.label === "arriba" || b.label === "abajo" ? "celda de " : "celda a la "}${b.label}`}
          className={cn(MOVE_BUTTON, b.className)}
          onClick={() => onMove(table, b.d[0], b.d[1])}
        >
          {b.icon}
        </button>
      ))}
    </>
  );
}

export function FloorTableTile({
  table,
  placement,
  editMode,
  nowMs,
  onSelect,
  onMove,
}: FloorTableTileProps) {
  const isCircle = Boolean(placement) && table.shape === "circle";
  const isOccupied = table.activeOrderId !== null;
  const alert = describeAlert(table);
  const className = cn(
    "flex flex-col gap-0.5 text-left",
    placement ? "p-4" : "p-3",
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
    : undefined;

  if (editMode) {
    return (
      <div className={cn(className, "items-center justify-center text-center")} style={style}>
        <span className="max-w-[70%] truncate text-base font-semibold text-[var(--ink-primary)]">
          {table.name}
        </span>
        <span className="text-sm text-[var(--ink-muted)]">{table.seats} lugares</span>
        <MoveCross table={table} onMove={onMove} />
      </div>
    );
  }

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
      <span className="text-sm text-[var(--ink-muted)]">{describeTable(table, nowMs, isCircle)}</span>
      {alert ? (
        <span className="text-sm font-medium text-[var(--status-warning)]">{alert}</span>
      ) : null}
      {isOccupied ? (
        <span
          className={cn(
            "text-lg font-semibold tabular-nums text-[var(--ink-primary)]",
            !isCircle && "mt-auto",
          )}
        >
          {formatMxn(table.activeTotalCents)}
        </span>
      ) : null}
    </button>
  );
}
