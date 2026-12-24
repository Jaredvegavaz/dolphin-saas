"use client";

import { ClipboardCheck } from "lucide-react";
import { EmptyState, StatusPill } from "@dolphin/ui";
import { RowButton, RowList } from "@/components/screen/RowList";
import { CycleCountSessionPanel } from "./CycleCountSessionPanel";
import {
  COUNT_STATE_LABELS,
  COUNT_STATE_VARIANTS,
  formatInventoryTimestamp,
  isOpenCount,
} from "./inventory-utils";
import type { InventoryItemDto, StockCountSessionDto, UomDto } from "./types";

const GRID = "md:grid-cols-[minmax(0,1fr)_10rem_8rem_8.5rem_1rem]";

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
        description="Cuenta lo que hay en cada zona. Al terminar verás las diferencias antes de ajustar."
      />
    );
  }

  const ordered = [...sessions].sort(
    (a, b) => Number(isOpenCount(b.state)) - Number(isOpenCount(a.state)),
  );

  return (
    <RowList
      label="Conteos"
      gridClassName={GRID}
      columns={[
        { label: "Conteo" },
        { label: "Fecha" },
        { label: "Contados", align: "right" },
        { label: "Estado" },
      ]}
    >
      {ordered.map((s) => {
        const date = formatInventoryTimestamp(s.createdAt, timezone);
        return (
          <RowButton
            key={s.id}
            gridClassName={GRID}
            title={s.name}
            subtitle={
              <>
                {s.zoneName ?? "Todas las zonas"} · {s.createdByName}
                <span className="tabular-nums md:hidden"> · {date}</span>
              </>
            }
            onOpen={() => onOpenSessionChange(s.id)}
          >
            <span className="tabular-nums hidden text-sm text-[var(--ink-secondary)] md:block">
              {date}
            </span>
            <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
              {s.lines.filter((line) => line.countedQty !== null).length} de {s.lines.length}
            </span>
            <span>
              <StatusPill variant={COUNT_STATE_VARIANTS[s.state]}>
                {COUNT_STATE_LABELS[s.state]}
              </StatusPill>
            </span>
          </RowButton>
        );
      })}
    </RowList>
  );
}
