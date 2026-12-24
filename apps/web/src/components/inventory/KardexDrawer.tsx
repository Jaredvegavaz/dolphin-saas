"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, History } from "lucide-react";
import type { StockMoveKind } from "@dolphin/db";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import {
  formatInventoryTimestamp,
  formatQty,
  isInboundMove,
  MOVE_KIND_LABELS,
} from "./inventory-utils";
import type { InventoryItemDto, StockMoveDto } from "./types";

interface KardexDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: InventoryItemDto | null;
  moves: StockMoveDto[];
  timezone: string;
}

const KIND_FILTER_OPTIONS: ReadonlyArray<{
  id: "ALL" | StockMoveKind;
  label: string;
}> = [
  { id: "ALL", label: "Todos" },
  { id: "RECEIPT", label: "Compras" },
  { id: "POS_BACKFLUSH", label: "Venta" },
  { id: "WASTE", label: "Mermas" },
  { id: "COUNT_ADJUST", label: "Conteos" },
  { id: "PREP_CONSUME", label: "Consumo lote" },
  { id: "PREP_PRODUCE", label: "Prod. lote" },
];

function getMoveBadgeVariant(kind: StockMoveKind): "available" | "occupied" | "warning" | "danger" | "neutral" {
  switch (kind) {
    case "RECEIPT":
    case "PREP_PRODUCE":
    case "POS_RETURN":
      return "available";
    case "WASTE":
      return "danger";
    case "COUNT_ADJUST":
      return "warning";
    case "POS_BACKFLUSH":
    case "PREP_CONSUME":
      return "occupied";
    default:
      return "neutral";
  }
}

export function KardexDrawer({
  open,
  onOpenChange,
  item,
  moves,
  timezone,
}: KardexDrawerProps) {
  const [kindFilter, setKindFilter] = useState<"ALL" | StockMoveKind>("ALL");

  const filteredMoves = useMemo(() => {
    return moves.filter((move) => {
      if (item && move.itemId !== item.id) return false;
      if (kindFilter !== "ALL" && move.kind !== kindFilter) return false;
      return true;
    });
  }, [item, kindFilter, moves]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-2xl">
        <SheetHeader>
          <SheetTitle>
            {item ? `Movimientos · ${item.name}` : "Movimientos de la sucursal"}
          </SheetTitle>
          <SheetDescription>
            Historial de entradas, ventas, mermas, ajustes de conteo y producción en lote.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {KIND_FILTER_OPTIONS.map((opt) => (
            <Button
              key={opt.id}
              type="button"
              size="sm"
              variant={kindFilter === opt.id ? "brand" : "glass"}
              onClick={() => setKindFilter(opt.id)}
            >
              {opt.label}
            </Button>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-2.5">
          {filteredMoves.length === 0 ? (
            <EmptyState
              icon={<History className="h-6 w-6" aria-hidden="true" />}
              title="Sin movimientos registrados"
              description="Los movimientos aparecerán aquí al registrar compras, ventas, mermas, conteos o lotes."
            />
          ) : (
            filteredMoves.map((move) => {
              const inbound = isInboundMove(move);
              const signedPrefix = inbound ? "+" : "-";
              return (
                <GlassPanel
                  key={move.id}
                  plane={1}
                  radius="card"
                  className="flex flex-col gap-2 p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={getMoveBadgeVariant(move.kind)} dot>
                        {MOVE_KIND_LABELS[move.kind]}
                      </Badge>
                      {!item ? (
                        <span className="text-sm font-semibold text-[var(--ink-primary)]">
                          {move.itemName}
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={
                        inbound
                          ? "tabular-nums inline-flex items-center gap-1 text-sm font-semibold text-[var(--status-available)]"
                          : "tabular-nums inline-flex items-center gap-1 text-sm font-semibold text-[var(--status-danger)]"
                      }
                    >
                      {inbound ? (
                        <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      )}
                      {signedPrefix}
                      {formatQty(move.stockUomDoneQty, 3)} {move.stockUomSymbol}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
                    <span>
                      {move.srcZoneName} → {move.destZoneName}
                      {move.wasteReasonName ? ` · Motivo: ${move.wasteReasonName}` : ""}
                    </span>
                    <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                      {formatCentsToMxn(move.totalValueCents)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                    <span>{move.notes ?? move.originType ?? "Movimiento directo"}</span>
                    <span className="tabular-nums">
                      {formatInventoryTimestamp(move.doneAt ?? move.createdAt, timezone)}
                      {move.createdByName ? ` · ${move.createdByName}` : ""}
                    </span>
                  </div>
                </GlassPanel>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
