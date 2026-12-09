"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  Clock,
  GitMerge,
  MoreHorizontal,
  TriangleAlert,
  Unlink,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  GlassPanel,
  StatusPill,
  cn,
} from "@dolphin/ui";
import { formatElapsedDuration, formatMxn, type FloorPlanTableDto } from "./types";

const STATUS_META = {
  FREE: { label: "Libre", variant: "available" as const },
  OCCUPIED: { label: "Ocupada", variant: "occupied" as const },
  BILL_REQUESTED: { label: "Cuenta", variant: "warning" as const },
  MERGED: { label: "Unida", variant: "neutral" as const },
};

export function FloorTableTile({
  table,
  spatial,
  editMode,
  canTakeOrders,
  nowMs,
  onSelect,
  onMerge,
  onUnmerge,
  onTransfer,
  onNudge,
}: {
  table: FloorPlanTableDto;
  spatial: boolean;
  editMode: boolean;
  canTakeOrders: boolean;
  nowMs: number;
  onSelect: (table: FloorPlanTableDto) => void;
  onMerge: (table: FloorPlanTableDto) => void;
  onUnmerge: (tableId: string) => void;
  onTransfer: (table: FloorPlanTableDto) => void;
  onNudge: (table: FloorPlanTableDto, dx: number, dy: number) => void;
}) {
  const meta = STATUS_META[table.status];
  const isCircle = table.shape === "circle";

  return (
    <GlassPanel
      plane={2}
      radius={isCircle && spatial ? "pill" : "card"}
      style={
        spatial
          ? {
              position: "absolute",
              left: table.posX,
              top: table.posY,
              width: Math.max(table.width, 138),
              minHeight: Math.max(table.height, 118),
            }
          : undefined
      }
      className={cn(
        "flex flex-col justify-between gap-2 p-3",
        "transition-[transform,background-color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
        !editMode && "spatial-hover-glass",
        table.status === "BILL_REQUESTED" && "ring-2 ring-[var(--status-warning)]",
        table.status === "OCCUPIED" && "ring-1 ring-[var(--accent-secondary)]",
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <button
          type="button"
          onClick={() => onSelect(table)}
          className="spatial-focus-ring flex min-h-11 flex-1 cursor-pointer flex-col items-start rounded-[var(--radius-control)] text-left"
        >
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            {table.name}
          </span>
          <span className="tabular-nums flex items-center gap-1 text-xs text-[var(--ink-secondary)]">
            <Users className="h-3 w-3" aria-hidden="true" />
            {table.activeOrderId ? `${table.guestCount}/${table.seats}` : `${table.seats} sillas`}
          </span>
        </button>

        {!editMode && canTakeOrders ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Opciones para ${table.name}`}
                className="spatial-focus-ring inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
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
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <StatusPill variant={meta.variant} size="sm">
          {meta.label}
        </StatusPill>

        {table.unsentDeltaCount > 0 ? (
          <Badge variant="danger" size="sm">
            +{table.unsentDeltaCount} cocina
          </Badge>
        ) : null}

        {table.hasAllergy ? (
          <Badge variant="warning" size="sm">
            <TriangleAlert className="h-3 w-3" aria-hidden="true" />
            Alergia
          </Badge>
        ) : null}
      </div>

      {table.activeOrderId ? (
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5 text-xs">
          <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
            {formatMxn(table.activeTotalCents)}
          </span>
          {table.openedAtIso ? (
            <span className="tabular-nums flex items-center gap-1 text-[var(--ink-muted)]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {formatElapsedDuration(table.openedAtIso, nowMs)}
            </span>
          ) : null}
        </div>
      ) : table.parentTableName ? (
        <span className="text-xs text-[var(--ink-muted)]">Con {table.parentTableName}</span>
      ) : table.mergedChildCount > 0 ? (
        <span className="text-xs text-[var(--accent-secondary)]">
          +{table.mergedChildCount} mesa(s) unida(s)
        </span>
      ) : null}

      {editMode ? (
        <div className="flex items-center justify-between gap-1 border-t border-[var(--border-subtle)] pt-1.5">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Mover izquierda"
            onClick={() => onNudge(table, -20, 0)}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Mover arriba"
            onClick={() => onNudge(table, 0, -20)}
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Mover abajo"
            onClick={() => onNudge(table, 0, 20)}
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Mover derecha"
            onClick={() => onNudge(table, 20, 0)}
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </GlassPanel>
  );
}
