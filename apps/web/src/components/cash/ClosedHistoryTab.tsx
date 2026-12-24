"use client";

import { FileText, History } from "lucide-react";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import { Badge, Button, EmptyState, GlassPanel, StatusPill } from "@dolphin/ui";
import type { ClosedCashSessionItem } from "./types";

export interface ClosedHistoryTabProps {
  closedHistory: ClosedCashSessionItem[];
  timeZone: string;
  onSelectSession: (session: ClosedCashSessionItem) => void;
}

export function ClosedHistoryTab({
  closedHistory,
  timeZone,
  onSelectSession,
}: ClosedHistoryTabProps) {
  if (closedHistory.length === 0) {
    return (
      <EmptyState
        icon={<History className="h-6 w-6" aria-hidden="true" />}
        title="Aún no hay cortes cerrados"
        description="Cuando cierres un turno aparecerá aquí con su ticket de cierre y desglose."
      />
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {closedHistory.map((item) => (
        <GlassPanel
          key={item.id}
          plane={1}
          radius="card"
          className="flex flex-wrap items-center justify-between gap-3 p-4"
        >
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[var(--ink-primary)]">
                {item.code}
              </span>
              <Badge variant="neutral" size="sm">
                {item.terminalName}
              </Badge>
              <StatusPill
                variant={
                  item.closingDiffCents === 0
                    ? "available"
                    : item.closingDiffCents > 0
                      ? "occupied"
                      : "danger"
                }
              >
                {formatCentsToMxn(item.closingDiffCents, {
                  showPlusSign: true,
                })}
              </StatusPill>
            </div>
            <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
              {formatDateInTimezone(item.closedAt, timeZone, {
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              · Ventas {formatCentsToMxn(item.summary.totalSalesCents)} · Contado{" "}
              {formatCentsToMxn(item.closingCashCents)}
            </p>
          </div>

          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={() => onSelectSession(item)}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>Ver ticket de cierre</span>
          </Button>
        </GlassPanel>
      ))}
    </div>
  );
}
