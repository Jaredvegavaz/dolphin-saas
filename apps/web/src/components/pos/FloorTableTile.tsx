"use client";

import type { ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  ChefHat,
  Clock,
  GitMerge,
  MoreHorizontal,
  TriangleAlert,
  Unlink,
  Users,
} from "lucide-react";
import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  GlassPanel,
  StatusPill,
  cn,
} from "@dolphin/ui";
import type { PlacedTable } from "./floor-layout";
import { formatElapsedDuration, formatMxn, type FloorPlanTableDto } from "./types";

const STATUS_META = {
  FREE: { label: "Libre", variant: "available" as const },
  OCCUPIED: { label: "Ocupada", variant: "occupied" as const },
  BILL_REQUESTED: { label: "Cuenta", variant: "warning" as const },
  MERGED: { label: "Unida", variant: "neutral" as const },
};

export interface FloorTableTileProps {
  table: FloorPlanTableDto;
  /** Grid placement. Omit to render a fluid card (phone list). */
  placement?: PlacedTable | null;
  editMode: boolean;
  canTakeOrders: boolean;
  nowMs: number;
  onSelect: (table: FloorPlanTableDto) => void;
  onMerge: (table: FloorPlanTableDto) => void;
  onUnmerge: (tableId: string) => void;
  onTransfer: (table: FloorPlanTableDto) => void;
  /** Moves the table by whole grid cells (edit mode). */
  onMove: (table: FloorPlanTableDto, dCol: number, dRow: number) => void;
}

function seatsLabel(table: FloorPlanTableDto): string {
  return table.activeOrderId ? `${table.guestCount}/${table.seats}` : `${table.seats} sillas`;
}

/** Icon-only chips: they never wrap and never push the tile taller. */
function AlertChips({ table }: { table: FloorPlanTableDto }) {
  if (table.unsentDeltaCount <= 0 && !table.hasAllergy) return null;
  return (
    <>
      {table.unsentDeltaCount > 0 ? (
        <Badge
          variant="danger"
          size="sm"
          className="shrink-0 gap-1 px-1.5"
          title={`${table.unsentDeltaCount} sin enviar a cocina`}
          aria-label={`${table.unsentDeltaCount} sin enviar a cocina`}
        >
          <span aria-hidden="true" className="inline-flex items-center gap-1">
            <ChefHat className="h-3 w-3" />+{table.unsentDeltaCount}
          </span>
        </Badge>
      ) : null}
      {table.hasAllergy ? (
        <Badge
          variant="warning"
          size="sm"
          className="shrink-0 px-1.5"
          title="Alergia en la orden"
          aria-label="Alergia en la orden"
        >
          <TriangleAlert className="h-3 w-3" aria-hidden="true" />
        </Badge>
      ) : null}
    </>
  );
}

/** One short line that is always present, so every tile has the same silhouette. */
function SummaryLine({
  table,
  nowMs,
  centered,
}: {
  table: FloorPlanTableDto;
  nowMs: number;
  centered?: boolean;
}) {
  const justify = centered ? "justify-center" : "justify-between";
  if (table.activeOrderId) {
    return (
      <div className={cn("flex min-w-0 items-center gap-2 text-xs", justify)}>
        <span className="tabular-nums shrink-0 font-semibold text-[var(--ink-primary)]">
          {formatMxn(table.activeTotalCents)}
        </span>
        {table.openedAtIso ? (
          <span className="tabular-nums flex shrink-0 items-center gap-1 text-[var(--ink-muted)]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {formatElapsedDuration(table.openedAtIso, nowMs)}
          </span>
        ) : null}
      </div>
    );
  }
  let text = "Sin comanda";
  let tone = "text-[var(--ink-muted)]";
  if (table.parentTableName) {
    text = `Con ${table.parentTableName}`;
  } else if (table.mergedChildCount > 0) {
    text = `+${table.mergedChildCount} unida${table.mergedChildCount === 1 ? "" : "s"}`;
    tone = "text-[var(--accent-secondary)]";
  }
  return (
    <div className={cn("flex min-w-0 items-center text-xs", justify)}>
      <span className={cn("truncate", tone)} title={text}>
        {text}
      </span>
    </div>
  );
}

/** Circle variant: elapsed time rides on the seats line so no line is wider than the circle's chord. */
function CircleSeatsLine({ table, nowMs }: { table: FloorPlanTableDto; nowMs: number }) {
  return (
    <span className="tabular-nums flex items-center gap-1 whitespace-nowrap text-xs leading-tight text-[var(--ink-secondary)]">
      <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
      {seatsLabel(table)}
      {table.activeOrderId && table.openedAtIso ? (
        <>
          <span aria-hidden="true">·</span>
          <Clock className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
          <span className="text-[var(--ink-muted)]">
            {formatElapsedDuration(table.openedAtIso, nowMs)}
          </span>
        </>
      ) : null}
    </span>
  );
}

function CircleSummaryLine({ table }: { table: FloorPlanTableDto }) {
  if (table.activeOrderId) {
    return (
      <span className="tabular-nums max-w-[104px] truncate text-xs font-semibold leading-tight text-[var(--ink-primary)]">
        {formatMxn(table.activeTotalCents)}
      </span>
    );
  }
  let text = "Sin comanda";
  let tone = "text-[var(--ink-muted)]";
  if (table.parentTableName) {
    text = `Con ${table.parentTableName}`;
  } else if (table.mergedChildCount > 0) {
    text = `+${table.mergedChildCount} unida${table.mergedChildCount === 1 ? "" : "s"}`;
    tone = "text-[var(--accent-secondary)]";
  }
  return (
    <span className={cn("max-w-[104px] truncate text-xs leading-tight", tone)} title={text}>
      {text}
    </span>
  );
}

function OptionsMenu({
  table,
  onSelect,
  onMerge,
  onUnmerge,
  onTransfer,
  className,
}: Pick<FloorTableTileProps, "table" | "onSelect" | "onMerge" | "onUnmerge" | "onTransfer"> & {
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Opciones para ${table.name}`}
          className={cn(
            "spatial-focus-ring pointer-events-auto relative z-10 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]",
            className,
          )}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onSelect(table)}>
          {table.activeOrderId ? "Abrir comanda" : "Ocupar mesa"}
        </DropdownMenuItem>
        {table.status === "FREE" ? (
          <DropdownMenuItem onSelect={() => onMerge(table)}>
            <GitMerge className="mr-2 h-4 w-4" aria-hidden="true" />
            Unir a otra mesa
          </DropdownMenuItem>
        ) : null}
        {table.status === "MERGED" ? (
          <DropdownMenuItem onSelect={() => onUnmerge(table.id)}>
            <Unlink className="mr-2 h-4 w-4" aria-hidden="true" />
            Separar mesa
          </DropdownMenuItem>
        ) : null}
        {table.activeOrderId ? (
          <DropdownMenuItem onSelect={() => onTransfer(table)}>
            <ArrowRightLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Transferir orden
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const MOVE_BUTTON =
  "spatial-focus-ring absolute z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--ink-secondary)] hover:bg-[var(--accent-secondary-soft)] hover:text-[var(--accent-secondary)]";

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
  canTakeOrders,
  nowMs,
  onSelect,
  onMerge,
  onUnmerge,
  onTransfer,
  onMove,
}: FloorTableTileProps) {
  const meta = STATUS_META[table.status];
  const spatial = Boolean(placement);
  const isCircle = spatial && table.shape === "circle";
  const showMenu = !editMode && canTakeOrders;

  // `outline` (not `ring`): the glass panel's inline box-shadow would override a ring.
  const ringClass =
    table.status === "BILL_REQUESTED"
      ? "outline outline-2 outline-[var(--status-warning)]"
      : table.status === "OCCUPIED"
        ? "outline outline-1 outline-[var(--accent-secondary)]"
        : null;

  const a11yLabel = `${table.name}, ${meta.label}, ${seatsLabel(table)}${
    table.activeOrderId ? `, ${formatMxn(table.activeTotalCents)}` : ""
  }`;

  const style = placement
    ? {
        position: "absolute" as const,
        left: placement.x,
        top: placement.y,
        width: placement.width,
        height: placement.height,
      }
    : undefined;

  return (
    <GlassPanel
      plane={2}
      radius={isCircle ? "pill" : "card"}
      style={style}
      className={cn(
        "transition-[background-color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
        !spatial && "h-[148px] w-full",
        !editMode && "spatial-hover-glass",
        ringClass,
      )}
    >
      {/* Whole tile is the tap target; the menu / move buttons sit above it. */}
      {!editMode ? (
        <button
          type="button"
          aria-label={a11yLabel}
          onClick={() => onSelect(table)}
          className="spatial-focus-ring absolute inset-0 z-0 cursor-pointer rounded-[inherit]"
        />
      ) : null}

      {editMode ? (
        <>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 px-11 text-center">
            <span className="max-w-full truncate text-xs font-semibold text-[var(--ink-primary)]">
              {table.name}
            </span>
            <span className="tabular-nums flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
              <Users className="h-3 w-3" aria-hidden="true" />
              {table.seats}
            </span>
          </div>
          <MoveCross table={table} onMove={onMove} />
        </>
      ) : isCircle ? (
        <>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 px-5 text-center">
            <span
              title={table.name}
              className="max-w-[104px] truncate text-sm font-semibold leading-tight text-[var(--ink-primary)]"
            >
              {table.name}
            </span>
            <CircleSeatsLine table={table} nowMs={nowMs} />
            <StatusPill variant={meta.variant} size="sm" className="mt-0.5">
              {meta.label}
            </StatusPill>
            <CircleSummaryLine table={table} />
          </div>
          <div className="pointer-events-none absolute -left-1 -top-1 z-10 flex gap-1">
            <AlertChips table={table} />
          </div>
          {showMenu ? (
            <OptionsMenu
              table={table}
              onSelect={onSelect}
              onMerge={onMerge}
              onUnmerge={onUnmerge}
              onTransfer={onTransfer}
              className="absolute -right-1 -top-1 border border-[var(--border-subtle)] bg-[var(--glass-plane-3)]"
            />
          ) : null}
        </>
      ) : (
        <div className="pointer-events-none relative z-[1] flex h-full flex-col gap-2 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col">
              <span
                title={table.name}
                className="truncate text-[15px] font-semibold leading-5 text-[var(--ink-primary)]"
              >
                {table.name}
              </span>
              <span className="tabular-nums flex items-center gap-1 text-xs leading-4 text-[var(--ink-secondary)]">
                <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                {seatsLabel(table)}
              </span>
            </div>
            {showMenu ? (
              <OptionsMenu
                table={table}
                onSelect={onSelect}
                onMerge={onMerge}
                onUnmerge={onUnmerge}
                onTransfer={onTransfer}
                className="-mr-1 -mt-0.5"
              />
            ) : null}
          </div>

          <div className="flex min-w-0 items-center gap-1">
            <StatusPill variant={meta.variant} size="sm" className="shrink-0">
              {meta.label}
            </StatusPill>
            <AlertChips table={table} />
          </div>

          <div className="mt-auto border-t border-[var(--border-subtle)] pt-2">
            <SummaryLine table={table} nowMs={nowMs} />
          </div>
        </div>
      )}
    </GlassPanel>
  );
}
