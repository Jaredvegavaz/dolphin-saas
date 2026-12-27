"use client";

import { useState } from "react";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import { Button, cn } from "@dolphin/ui";
import { RowButton, RowList } from "@/components/screen/RowList";
import { describeDifference } from "./ShiftReport";
import type { ClosedCashSessionItem } from "./types";

const FIRST_ROWS = 5;

/** Past closings, newest first. */
export function ClosedHistoryList({
  closedHistory,
  timeZone,
  showsTerminal,
  onSelectSession,
}: {
  closedHistory: ClosedCashSessionItem[];
  timeZone: string;
  showsTerminal: boolean;
  onSelectSession: (session: ClosedCashSessionItem) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (closedHistory.length === 0) return null;
  const visible = showAll ? closedHistory : closedHistory.slice(0, FIRST_ROWS);

  return (
    <section aria-labelledby="closed-shifts-title" className="flex flex-col gap-3">
      <h2 id="closed-shifts-title" className="text-lg font-semibold text-[var(--ink-primary)]">
        Cortes anteriores
      </h2>
      <RowList label="Cortes anteriores">
        {visible.map((item) => (
          <RowButton
            key={item.id}
            gridClassName="md:grid-cols-[minmax(0,1fr)_10rem_1rem]"
            title={formatDateInTimezone(item.closedAt, timeZone, {
              weekday: "long",
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            })}
            subtitle={
              <span className="tabular-nums">
                {[
                  item.closedByName ?? item.openedByName,
                  showsTerminal ? item.terminalName : null,
                  `Vendido ${formatCentsToMxn(item.summary.totalSalesCents)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            }
            onOpen={() => onSelectSession(item)}
          >
            <span
              className={cn(
                "tabular-nums text-right text-sm",
                item.closingDiffCents < 0
                  ? "font-medium text-[var(--status-danger)]"
                  : "text-[var(--ink-secondary)]",
              )}
            >
              {describeDifference(item.closingDiffCents)}
            </span>
          </RowButton>
        ))}
      </RowList>
      {closedHistory.length > visible.length ? (
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 self-start"
          onClick={() => setShowAll(true)}
        >
          Ver los {closedHistory.length}
        </Button>
      ) : null}
    </section>
  );
}
