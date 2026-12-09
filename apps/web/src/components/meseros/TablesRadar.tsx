"use client";

import { useState } from "react";
import { BellRing, Clock, Receipt, TriangleAlert, Users } from "lucide-react";
import { motion } from "motion/react";
import {
  Badge,
  EmptyState,
  GlassPanel,
  PillBar,
  StatusPill,
  cn,
  useSpatialReducedMotion,
} from "@dolphin/ui";
import { formatMxn, type FloorPlanFloorDto } from "@/components/pos/types";
import type { WaiterReadyOrderDto, WaiterTableDto } from "@/components/meseros/types";
import { formatWaiterTimer } from "@/schemas/waiter";

export interface TablesRadarProps {
  floors: FloorPlanFloorDto[];
  tables: WaiterTableDto[];
  readyOrders: WaiterReadyOrderDto[];
  nowMs: number;
  openingTableId: string | null;
  onSelectTable: (table: WaiterTableDto) => void;
  onJumpToReady: () => void;
}

export function TablesRadar({
  floors,
  tables,
  readyOrders,
  nowMs,
  openingTableId,
  onSelectTable,
  onJumpToReady,
}: TablesRadarProps) {
  const reducedMotion = useSpatialReducedMotion();
  const [selectedFloorId, setSelectedFloorId] = useState<string>(
    () => floors[0]?.id ?? "ALL",
  );

  const rootTables = tables.filter((t) => t.parentTableId === null);
  const activeFloorId =
    selectedFloorId === "ALL" || floors.some((f) => f.id === selectedFloorId)
      ? selectedFloorId
      : (floors[0]?.id ?? "ALL");

  const visibleTables =
    activeFloorId === "ALL"
      ? rootTables
      : rootTables.filter((t) => t.floorId === activeFloorId);

  const freeCount = visibleTables.filter((t) => t.status === "FREE").length;
  const occupiedCount = visibleTables.filter((t) => t.status !== "FREE").length;
  const readyCount = visibleTables.filter((t) => t.hasReadyItems).length;

  const pillItems = [
    ...floors.map((floor) => ({
      id: floor.id,
      label: floor.name,
      count: rootTables.filter((t) => t.floorId === floor.id).length,
    })),
    ...(floors.length > 1
      ? [{ id: "ALL", label: "Todas", count: rootTables.length }]
      : []),
  ];

  return (
    <section aria-label="Radar de mesas" className="flex flex-col gap-4">
      {readyOrders.length > 0 ? (
        <button
          type="button"
          onClick={onJumpToReady}
          className="spatial-focus-ring w-full cursor-pointer text-left transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.99] motion-reduce:transition-none"
        >
          <GlassPanel
            plane={3}
            radius="card"
            className="flex min-h-14 items-center justify-between gap-3 border border-[var(--status-available)] bg-[var(--status-available-soft)] px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--status-available)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {readyOrders.length === 1
                    ? "1 comanda lista en cocina"
                    : `${readyOrders.length} comandas listas en cocina`}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  Toca para recoger y entregar
                </span>
              </div>
            </div>
            <Badge variant="available" size="md">
              Ver listos
            </Badge>
          </GlassPanel>
        </button>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {pillItems.length > 0 ? (
          <PillBar
            ariaLabel="Salones del restaurante"
            items={pillItems}
            value={activeFloorId}
            onValueChange={setSelectedFloorId}
            className="w-full sm:w-auto"
          />
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <StatusPill variant="available">{freeCount} libres</StatusPill>
          <StatusPill variant="occupied">{occupiedCount} ocupadas</StatusPill>
          {readyCount > 0 ? (
            <StatusPill variant="warning">{readyCount} con platos listos</StatusPill>
          ) : null}
        </div>
      </div>

      {visibleTables.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            title="Sin mesas en este salón"
            description="Configura mesas desde el panel de piso o cambia de salón."
          />
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visibleTables.map((table) => {
            const isLoading = openingTableId === table.id;
            const isFree = table.status === "FREE";
            const isBillRequested = table.status === "BILL_REQUESTED";

            return (
              <button
                key={table.id}
                type="button"
                disabled={isLoading}
                onClick={() => onSelectTable(table)}
                className={cn(
                  "spatial-focus-ring group relative flex min-h-36 w-full cursor-pointer flex-col text-left transition-transform duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                  !reducedMotion && "active:scale-[0.97]",
                  isLoading && "opacity-65",
                )}
              >
                <GlassPanel
                  plane={table.hasReadyItems ? 3 : 2}
                  radius="card"
                  className={cn(
                    "flex h-full w-full flex-col justify-between gap-3 border p-3.5",
                    table.hasReadyItems
                      ? "border-[var(--status-available)]"
                      : isBillRequested
                        ? "border-[var(--status-warning)]"
                        : !isFree
                          ? "border-[var(--accent-secondary)]"
                          : "border-[var(--border-subtle)]",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
                        {table.name}
                      </h3>
                      <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                        {table.seats} lugares
                        {table.mergedChildCount > 0 ? ` · +${table.mergedChildCount}` : ""}
                      </p>
                    </div>

                    <StatusPill
                      variant={
                        isFree
                          ? "available"
                          : isBillRequested
                            ? "warning"
                            : "occupied"
                      }
                    >
                      {isFree ? "Libre" : isBillRequested ? "Cuenta" : "Ocupada"}
                    </StatusPill>
                  </div>

                  {table.hasReadyItems || table.hasAllergy ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {table.hasReadyItems ? (
                        reducedMotion ? (
                          <span className="tabular-nums inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--status-available)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]">
                            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Listo ({table.readyItemsCount})</span>
                          </span>
                        ) : (
                          <motion.span
                            animate={{ scale: [1, 1.04, 1], opacity: [0.92, 1, 0.92] }}
                            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                            className="tabular-nums inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--status-available)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                          >
                            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Listo ({table.readyItemsCount})</span>
                          </motion.span>
                        )
                      ) : null}

                      {table.hasAllergy ? (
                        <Badge variant="danger">
                          <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                          <span>Alergia</span>
                        </Badge>
                      ) : null}
                    </div>
                  ) : null}

                  {isFree ? (
                    <div className="mt-auto flex items-center justify-between pt-1 text-xs font-medium text-[var(--ink-muted)]">
                      <span>Tocar para abrir</span>
                      <span className="tabular-nums">#{table.tableNumber}</span>
                    </div>
                  ) : (
                    <div className="mt-auto flex flex-col gap-1.5 pt-1">
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
                        <span className="tabular-nums inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {table.guestCount}
                        </span>
                        <span className="tabular-nums inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatWaiterTimer(table.openedAtIso, nowMs)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-[var(--ink-muted)]">
                          {table.waiterName ?? "En piso"}
                        </span>
                        <span className="tabular-nums inline-flex items-center gap-1 text-sm font-semibold text-[var(--ink-primary)]">
                          {isBillRequested ? (
                            <Receipt
                              className="h-3.5 w-3.5 text-[var(--status-warning)]"
                              aria-hidden="true"
                            />
                          ) : null}
                          {formatMxn(table.activeTotalCents)}
                        </span>
                      </div>
                    </div>
                  )}
                </GlassPanel>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
