"use client";

import { Trash2 } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import { Badge, EmptyState, GlassPanel } from "@dolphin/ui";
import { formatInventoryTimestamp, formatQty } from "./inventory-utils";
import type { StockMoveDto } from "./types";

interface WasteHistoryPanelProps {
  wasteMoves: StockMoveDto[];
  timezone: string;
}

export function WasteHistoryPanel({
  wasteMoves,
  timezone,
}: WasteHistoryPanelProps) {
  return (
    <GlassPanel
      plane={1}
      radius="card"
      className="flex flex-col gap-3 p-4 sm:p-5 lg:col-span-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-[var(--ink-primary)]">
          Mermas recientes
        </h3>
        <Badge variant="neutral" className="tabular-nums">
          {wasteMoves.length}
        </Badge>
      </div>

      {wasteMoves.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="h-6 w-6" aria-hidden="true" />}
          title="Sin mermas registradas"
          description="Cada registro aparecerá aquí con su impacto económico AVCO y registro de auditoría."
        />
      ) : (
        <div className="flex max-h-[600px] flex-col gap-2.5 overflow-y-auto pr-1">
          {wasteMoves.slice(0, 20).map((move) => (
            <GlassPanel
              key={move.id}
              plane={2}
              radius="control"
              className="flex flex-col gap-1.5 p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {move.itemName}
                </span>
                <span className="tabular-nums text-sm font-semibold text-[var(--status-danger)]">
                  -{formatQty(move.stockUomDoneQty, 2)} {move.stockUomSymbol}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {move.wasteReasonName ? (
                    <Badge variant="warning">{move.wasteReasonName}</Badge>
                  ) : null}
                  <span className="text-[var(--ink-secondary)]">
                    {move.srcZoneName}
                  </span>
                </div>
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(move.totalValueCents)}
                </span>
              </div>
              {move.notes ? (
                <p className="text-xs text-[var(--ink-secondary)]">{move.notes}</p>
              ) : null}
              <div className="tabular-nums text-[11px] text-[var(--ink-muted)]">
                {formatInventoryTimestamp(move.doneAt ?? move.createdAt, timezone)}
                {move.createdByName ? ` · ${move.createdByName}` : ""}
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
    </GlassPanel>
  );
}
