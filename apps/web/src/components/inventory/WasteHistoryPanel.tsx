"use client";

import { formatCentsToMxn } from "@dolphin/domain";
import { Badge, Button, GlassPanel } from "@dolphin/ui";
import { describeQuantity } from "@/lib/quantities";
import { formatInventoryTimestamp } from "./inventory-utils";
import type { StockMoveDto } from "./types";

interface WasteHistoryPanelProps {
  wasteMoves: StockMoveDto[];
  timezone: string;
  onOpenHistory: () => void;
}

const RECENT_WASTE = 5;

export function WasteHistoryPanel({ wasteMoves, timezone, onOpenHistory }: WasteHistoryPanelProps) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Mermas recientes</h3>
        {wasteMoves.length > RECENT_WASTE ? (
          <Button type="button" size="sm" variant="ghost" onClick={onOpenHistory}>
            Ver más
          </Button>
        ) : null}
      </div>

      {wasteMoves.length === 0 ? (
        <p className="text-sm text-[var(--ink-secondary)]">Aún no hay mermas registradas.</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {wasteMoves.slice(0, RECENT_WASTE).map((move) => (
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
                  −{describeQuantity(move.stockUomDoneQty, move.stockUomSymbol)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {move.wasteReasonName ? (
                    <Badge variant="warning">{move.wasteReasonName}</Badge>
                  ) : null}
                  <span className="text-[var(--ink-secondary)]">{move.srcZoneName}</span>
                </div>
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(move.totalValueCents)}
                </span>
              </div>
              {move.notes ? (
                <p className="text-xs text-[var(--ink-secondary)]">{move.notes}</p>
              ) : null}
              <div className="tabular-nums text-xs text-[var(--ink-muted)]">
                {formatInventoryTimestamp(move.doneAt ?? move.createdAt, timezone)}
                {move.createdByName ? ` · ${move.createdByName}` : ""}
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
    </section>
  );
}
