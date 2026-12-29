"use client";

import { useState } from "react";
import { ChevronRight, ConciergeBell, LayoutGrid, Plus, TriangleAlert, User } from "lucide-react";
import {
  Button,
  cn,
  EmptyState,
  GlassPanel,
  PillBar,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import { formatMenuPrice, type FloorPlanFloorDto } from "@/components/pos/types";
import type { WaiterReadyOrderDto, WaiterTableDto } from "@/components/meseros/types";
import { describeElapsed } from "@/lib/elapsed";
import { describeTableState, shortTableName, type TableTone } from "./table-state";

export interface TablesRadarProps {
  floors: FloorPlanFloorDto[];
  tables: WaiterTableDto[];
  readyOrders: WaiterReadyOrderDto[];
  personName: string;
  nowMs: number;
  openingTableId: string | null;
  onSelectTable: (table: WaiterTableDto) => void;
  onJumpToReady: () => void;
}

const TONE_CLASS: Record<TableTone, string> = {
  ready: "font-semibold text-[var(--accent-primary)]",
  warning: "font-medium text-[var(--status-warning)]",
  muted: "text-[var(--ink-muted)]",
  normal: "text-[var(--ink-primary)]",
};

/** Tables of the shift: first the ones this person opened, with the whole floor one tap away. */
export function TablesRadar({
  floors,
  tables,
  readyOrders,
  personName,
  nowMs,
  openingTableId,
  onSelectTable,
  onJumpToReady,
}: TablesRadarProps) {
  const rootTables = tables.filter((table) => table.parentTableId === null);
  const mine = rootTables.filter(
    (table) => table.status !== "FREE" && table.waiterName === personName,
  );
  const [chosenView, setChosenView] = useState<"mine" | "all" | null>(null);
  const [chosenFloorId, setChosenFloorId] = useState<string | null>(null);
  const [choosingFree, setChoosingFree] = useState(false);

  const view = chosenView ?? (mine.length > 0 ? "mine" : "all");
  const floorId = floors.some((floor) => floor.id === chosenFloorId)
    ? chosenFloorId
    : (floors[0]?.id ?? null);
  const onFloor = rootTables.filter((table) => floorId === null || table.floorId === floorId);
  const free = rootTables.filter((table) => table.status === "FREE");
  const visible = view === "mine" ? mine : onFloor;

  const floorPills =
    floors.length > 1 ? (
      <PillBar
        ariaLabel="Salones del restaurante"
        items={floors.map((floor) => ({ id: floor.id, label: floor.name }))}
        value={floorId ?? ""}
        onValueChange={setChosenFloorId}
      />
    ) : null;

  return (
    <section aria-label="Mesas" className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {view === "mine" ? "Mis mesas" : "Todas las mesas"}
          </h1>
          <p className="truncate text-sm text-[var(--ink-muted)]">
            {view === "mine"
              ? `${personName}, ${mine.length === 1 ? "1 abierta" : `${mine.length} abiertas`}`
              : `${free.length} libres de ${rootTables.length}`}
          </p>
        </div>
        <Button
          type="button"
          variant="glass"
          className="shrink-0"
          onClick={() => setChosenView(view === "mine" ? "all" : "mine")}
        >
          {view === "mine" ? (
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          ) : (
            <User className="h-5 w-5" aria-hidden="true" />
          )}
          {view === "mine" ? "Todas" : "Mis mesas"}
        </Button>
      </header>

      <ReadyCard orders={readyOrders} onOpen={onJumpToReady} />
      {view === "all" ? floorPills : null}

      {visible.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            title={view === "mine" ? "No tienes mesas abiertas" : "Este salón no tiene mesas"}
            description={
              view === "mine"
                ? "Abre una y aparecerá aquí."
                : "Se agregan en la administración, en Mesas."
            }
          />
        </GlassPanel>
      ) : (
        <GlassPanel asChild plane={2} radius="card" className="overflow-hidden">
          <ul className="divide-y divide-[var(--border-subtle)]">
            {visible.map((table) => (
              <li key={table.id}>
                <TableRow
                  table={table}
                  nowMs={nowMs}
                  showWaiter={view === "all"}
                  loading={openingTableId === table.id}
                  onSelect={() => onSelectTable(table)}
                />
              </li>
            ))}
          </ul>
        </GlassPanel>
      )}

      {view === "mine" && free.length > 0 ? (
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full"
          onClick={() => setChoosingFree(true)}
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          Abrir otra mesa
        </Button>
      ) : null}

      <Sheet open={choosingFree} onOpenChange={setChoosingFree}>
        <SheetContent side="bottom" className="mx-auto max-h-[80dvh] max-w-lg gap-4 pb-8">
          <SheetHeader>
            <SheetTitle>¿Qué mesa vas a abrir?</SheetTitle>
            <SheetDescription>Solo se muestran las que están libres.</SheetDescription>
          </SheetHeader>
          {floorPills}
          <ul className="grid grid-cols-3 gap-3 overflow-y-auto p-px">
            {free
              .filter((table) => floorId === null || table.floorId === floorId)
              .map((table) => (
                <li key={table.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setChoosingFree(false);
                      onSelectTable(table);
                    }}
                    className="spatial-focus-ring spatial-hover-surface flex min-h-20 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[var(--radius-control)] border border-[var(--border-control)] px-2 text-center"
                  >
                    <span className="max-w-full truncate text-lg font-semibold text-[var(--ink-primary)]">
                      {shortTableName(table.name)}
                    </span>
                    <span className="text-xs text-[var(--ink-muted)]">{table.seats} lugares</span>
                  </button>
                </li>
              ))}
          </ul>
        </SheetContent>
      </Sheet>
    </section>
  );
}

function ReadyCard({
  orders,
  onOpen,
}: {
  orders: readonly WaiterReadyOrderDto[];
  onOpen: () => void;
}) {
  const first = orders[0];
  if (!first) return null;
  const pieces = first.items.reduce((sum, item) => sum + item.qty, 0);
  const title = first.tableName ?? `Pedido ${first.dailyFolio}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="spatial-focus-ring flex min-h-20 w-full cursor-pointer items-center gap-4 rounded-[var(--radius-card)] bg-[var(--accent-primary)] px-4 py-3 text-left text-[var(--accent-primary-foreground)]"
    >
      <ConciergeBell className="h-7 w-7 shrink-0" aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-semibold">
          {orders.length === 1
            ? `${title}: lista para recoger`
            : `${title} y ${orders.length - 1} más: listas para recoger`}
        </span>
        <span className="text-sm opacity-85">
          {orders.length === 1
            ? `${pieces === 1 ? "1 platillo" : `${pieces} platillos`} en cocina`
            : "Toca para ver qué lleva cada una"}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
    </button>
  );
}

function TableRow({
  table,
  nowMs,
  showWaiter,
  loading,
  onSelect,
}: {
  table: WaiterTableDto;
  nowMs: number;
  showWaiter: boolean;
  loading: boolean;
  onSelect: () => void;
}) {
  const isFree = table.status === "FREE";
  const state = describeTableState(table);
  const details = isFree
    ? `${table.seats} lugares`
    : [
        describeElapsed(table.openedAtIso, nowMs),
        table.guestCount === 1 ? "1 persona" : `${table.guestCount} personas`,
        showWaiter ? table.waiterName : null,
      ]
        .filter(Boolean)
        .join(", ");

  return (
    <button
      type="button"
      disabled={loading}
      aria-label={`${table.name}, ${state.label}`}
      onClick={onSelect}
      className={cn(
        "spatial-focus-ring spatial-hover-surface flex min-h-18 w-full cursor-pointer items-center gap-4 px-4 py-2.5 text-left",
        loading && "opacity-60",
      )}
    >
      <span
        className={cn(
          "min-w-9 max-w-28 truncate text-2xl font-semibold tracking-[-0.02em]",
          isFree ? "text-[var(--ink-muted)]" : "text-[var(--ink-primary)]",
        )}
      >
        {shortTableName(table.name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("text-base", TONE_CLASS[state.tone])}>{state.label}</span>
        <span className="truncate text-sm text-[var(--ink-muted)]">{details}</span>
        {table.hasAllergy ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--status-danger)]">
            <TriangleAlert className="h-4 w-4" aria-hidden="true" />
            Alergia
          </span>
        ) : null}
      </span>
      {isFree ? (
        <span className="text-base font-medium text-[var(--accent-primary)]">Abrir</span>
      ) : (
        <span className="text-base font-semibold tabular-nums text-[var(--ink-primary)]">
          {formatMenuPrice(table.activeTotalCents)}
        </span>
      )}
    </button>
  );
}
