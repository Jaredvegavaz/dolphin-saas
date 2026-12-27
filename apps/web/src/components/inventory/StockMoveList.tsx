import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { StockMoveKind } from "@dolphin/db";
import { formatCentsToMxn } from "@dolphin/domain";
import { Badge, GlassPanel } from "@dolphin/ui";
import { describeQuantity } from "@/lib/quantities";
import {
  formatInventoryTimestamp,
  isInboundMove,
  MOVE_KIND_LABELS,
} from "./inventory-utils";
import type { StockMoveDto } from "./types";

interface StockMoveListProps {
  moves: StockMoveDto[];
  timezone: string;
  showItemName: boolean;
}

function getMoveBadgeVariant(
  kind: StockMoveKind,
): "available" | "occupied" | "warning" | "danger" | "neutral" {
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

export function StockMoveList({ moves, timezone, showItemName }: StockMoveListProps) {
  return (
    <div className="flex flex-col gap-2.5">
      {moves.map((move) => {
        const inbound = isInboundMove(move);
        const signedPrefix = inbound ? "+" : "-";
        return (
          <GlassPanel key={move.id} plane={1} radius="card" className="flex flex-col gap-2 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={getMoveBadgeVariant(move.kind)} dot>
                  {MOVE_KIND_LABELS[move.kind]}
                </Badge>
                {showItemName ? (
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
                {describeQuantity(move.stockUomDoneQty, move.stockUomSymbol)}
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
              <span>{move.notes ?? ""}</span>
              <span className="tabular-nums">
                {formatInventoryTimestamp(move.doneAt ?? move.createdAt, timezone)}
                {move.createdByName ? ` · ${move.createdByName}` : ""}
              </span>
            </div>
          </GlassPanel>
        );
      })}
    </div>
  );
}
