"use client";

import { Button, StatusPill, cn } from "@dolphin/ui";
import type { SampleTable } from "./preview-data";

export interface PreviewMesasTabProps {
  tables: readonly SampleTable[];
  selectedTable: SampleTable;
  onSelectTable: (tableId: string) => void;
  onCycleTableState: (tableId: string) => void;
  reducedMotion: boolean;
}

/** Interactive floor-plan table grid and active check inspector. */
export function PreviewMesasTab({
  tables,
  selectedTable,
  onSelectTable,
  onCycleTableState,
  reducedMotion,
}: PreviewMesasTabProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="grid grid-cols-2 gap-2.5">
        {tables.map((table) => {
          const isSelected = table.id === selectedTable.id;
          return (
            <button
              key={table.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectTable(table.id)}
              className={cn(
                "spatial-focus-ring flex min-h-24 flex-col justify-between gap-2 rounded-[var(--radius-control)] border p-3 text-left",
                "transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)]",
                !reducedMotion && "active:scale-[0.98]",
                "motion-reduce:transition-none motion-reduce:active:scale-100",
                isSelected
                  ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-subtle-hover)]",
              )}
            >
              <div className="flex items-start justify-between gap-1.5">
                <span className="text-sm font-medium text-[var(--ink-primary)]">
                  {table.name}
                </span>
                <span className="tabular-nums text-xs font-medium text-[var(--ink-secondary)]">
                  {table.totalMxn}
                </span>
              </div>
              <div className="flex flex-col items-start gap-1.5">
                <span className="text-xs text-[var(--ink-secondary)]">
                  {table.zone}
                </span>
                <StatusPill variant={table.state} size="sm">
                  {table.stateLabel}
                </StatusPill>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-col justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5 md:border-t-0 md:border-l md:pt-0 md:pl-4">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              {selectedTable.name}
            </span>
            <StatusPill variant={selectedTable.state} size="sm">
              {selectedTable.stateLabel}
            </StatusPill>
          </div>

          {selectedTable.courses.length > 0 ? (
            <ul className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
              {selectedTable.courses.map((line) => (
                <li
                  key={`${line.course}-${line.item}`}
                  className="flex items-baseline justify-between gap-2 text-xs"
                >
                  <span className="min-w-0 truncate text-[var(--ink-primary)]">
                    {line.item}
                  </span>
                  <span className="tabular-nums shrink-0 font-medium text-[var(--ink-secondary)]">
                    {line.priceMxn}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-[var(--border-subtle)] pt-2.5 text-xs text-[var(--ink-secondary)]">
              Mesa disponible para asignar comensales y abrir comanda
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
          <div className="flex flex-col">
            <span className="text-xs text-[var(--ink-secondary)]">
              Total cuenta
            </span>
            <span className="tabular-nums text-sm font-medium text-[var(--ink-primary)]">
              {selectedTable.totalMxn}
            </span>
          </div>
          <Button
            type="button"
            variant="brand"
            size="sm"
            shape="control"
            onClick={() => onCycleTableState(selectedTable.id)}
          >
            {selectedTable.state === "available"
              ? "Abrir mesa"
              : selectedTable.state === "occupied"
                ? "Solicitar cuenta"
                : "Reabrir mesa"}
          </Button>
        </div>
      </div>
    </div>
  );
}
