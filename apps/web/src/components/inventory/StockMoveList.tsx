import { formatCentsToMxn } from "@dolphin/domain";
import { formatMoment } from "@/lib/moments";
import { describeQuantity } from "@/lib/quantities";
import { joinFacts } from "@/lib/text";
import { isInboundMove, MOVE_KIND_LABELS } from "./inventory-utils";
import type { StockMoveDto } from "./types";

interface StockMoveListProps {
  moves: StockMoveDto[];
  timezone: string;
  showItemName: boolean;
}

function describeMove(move: StockMoveDto): string {
  if (move.originType === "InitialStock") return "Lo que ya tenías";
  if (move.kind === "POS_BACKFLUSH" && move.notes) return move.notes;
  const label = MOVE_KIND_LABELS[move.kind];
  return move.wasteReasonName ? `${label}, ${move.wasteReasonName.toLowerCase()}` : label;
}

/** What entered and what left, newest first. */
export function StockMoveList({ moves, timezone, showItemName }: StockMoveListProps) {
  return (
    <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
      {moves.map((move) => {
        const what = describeMove(move);
        return (
          <li key={move.id} className="flex items-start justify-between gap-3 py-2.5">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium text-[var(--ink-primary)]">
                {showItemName ? move.itemName : what}
              </span>
              <span className="text-sm text-[var(--ink-secondary)]">
                {joinFacts([
                  showItemName && what,
                  move.kind === "WASTE" && move.notes,
                  formatMoment(move.doneAt ?? move.createdAt, timezone),
                  move.createdByName,
                ])}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums text-sm">
              <span className="font-semibold text-[var(--ink-primary)]">
                {isInboundMove(move) ? "+" : "−"}
                {describeQuantity(move.stockUomDoneQty, move.stockUomSymbol)}
              </span>
              <span className="text-[var(--ink-secondary)]">
                {formatCentsToMxn(move.totalValueCents)}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
