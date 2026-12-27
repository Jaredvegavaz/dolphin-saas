import { Button } from "@dolphin/ui";
import { StockMoveList } from "./StockMoveList";
import type { StockMoveDto } from "./types";

interface WasteHistoryPanelProps {
  wasteMoves: StockMoveDto[];
  timezone: string;
  onOpenHistory: () => void;
}

const RECENT_WASTE = 5;

export function WasteHistoryPanel({ wasteMoves, timezone, onOpenHistory }: WasteHistoryPanelProps) {
  return (
    <section className="flex flex-col">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Lo último que se perdió</h3>
        {wasteMoves.length > RECENT_WASTE ? (
          <Button type="button" size="sm" variant="ghost" onClick={onOpenHistory}>
            Ver todo
          </Button>
        ) : null}
      </div>
      <StockMoveList moves={wasteMoves.slice(0, RECENT_WASTE)} timezone={timezone} showItemName />
    </section>
  );
}
