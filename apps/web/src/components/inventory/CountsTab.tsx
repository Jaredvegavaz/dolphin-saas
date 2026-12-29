"use client";

import { ClipboardCheck } from "lucide-react";
import { EmptyState, StatusPill } from "@dolphin/ui";
import { RowButton, RowList } from "@/components/screen/RowList";
import { formatMoment } from "@/lib/moments";
import { joinFacts } from "@/lib/text";
import { CycleCountSessionPanel } from "./CycleCountSessionPanel";
import {
  COUNT_STATE_LABELS,
  COUNT_STATE_VARIANTS,
  isOpenCount,
} from "./inventory-utils";
import type { InventoryItemDto, StockCountSessionDto, UomDto } from "./types";

const GRID = "md:grid-cols-[minmax(0,1fr)_6rem_8.5rem_1rem]";

interface CountsTabProps {
  sessions: StockCountSessionDto[];
  items: InventoryItemDto[];
  uoms: UomDto[];
  timezone: string;
  canManageInventory: boolean;
  canOperateFloor: boolean;
  openSessionId: string | null;
  onOpenSessionChange: (sessionId: string | null) => void;
}

export function CountsTab({
  sessions,
  items,
  uoms,
  timezone,
  canManageInventory,
  canOperateFloor,
  openSessionId,
  onOpenSessionChange,
}: CountsTabProps) {
  const session = sessions.find((s) => s.id === openSessionId);

  if (session) {
    return (
      <CycleCountSessionPanel
        key={`${session.id}:${session.state}:${session.lines.length}`}
        session={session}
        items={items}
        uoms={uoms}
        timezone={timezone}
        canManageInventory={canManageInventory}
        canOperateFloor={canOperateFloor}
        onClose={() => onOpenSessionChange(null)}
      />
    );
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardCheck className="h-6 w-6" aria-hidden="true" />}
        title="Aún no hay conteos"
        description="Cuenta lo que hay de verdad y te decimos si falta o sobra algo."
      />
    );
  }

  const ordered = [...sessions].sort(
    (a, b) => Number(isOpenCount(b.state)) - Number(isOpenCount(a.state)),
  );

  return (
    <RowList label="Conteos">
      {ordered.map((count) => {
        const counted = count.lines.filter((line) => line.countedQty !== null).length;
        return (
          <RowButton
            key={count.id}
            gridClassName={GRID}
            title={count.name}
            subtitle={joinFacts([formatMoment(count.createdAt, timezone), count.createdByName])}
            onOpen={() => onOpenSessionChange(count.id)}
          >
            <span className="tabular-nums text-right text-sm text-[var(--ink-secondary)]">
              {isOpenCount(count.state) ? `${counted} de ${count.lines.length}` : ""}
            </span>
            <span>
              {count.state === "POSTED" ? null : (
                <StatusPill variant={COUNT_STATE_VARIANTS[count.state]}>
                  {COUNT_STATE_LABELS[count.state]}
                </StatusPill>
              )}
            </span>
          </RowButton>
        );
      })}
    </RowList>
  );
}
