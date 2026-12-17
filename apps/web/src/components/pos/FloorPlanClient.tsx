"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGrid, Plus, Store } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  PillBar,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { updateTableLayoutAction } from "@/actions/pos-floor";
import { unmergeTableAction } from "@/actions/pos-table-transfer";
import { MergeOrTransferDialog, OpenTableDialog } from "./FloorPlanActionDialogs";
import { CreateFloorDialog, CreateTableDialog } from "./FloorPlanDialogs";
import { FloorTableTile } from "./FloorTableTile";
import {
  TILE_H,
  TILE_W,
  cellKey,
  cellOrigin,
  cellToPosition,
  isInsideGrid,
  layoutFloor,
} from "./floor-layout";
import type { FloorPlanBootstrap, FloorPlanTableDto } from "./types";

/** Never shrink the plan below this: smaller than ~70% the tile text stops being legible. */
const MIN_PLAN_SCALE = 0.7;

/** Scale factor (<= 1) that makes a canvas of `canvasWidth` fit the width of the observed element. */
function useFitScale(canvasWidth: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (available: number) => {
      if (available <= 0) return;
      setScale(Math.max(MIN_PLAN_SCALE, Math.min(1, available / canvasWidth)));
    };
    update(el.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [canvasWidth]);

  return { ref, scale };
}

export function FloorPlanClient({ data }: { data: FloorPlanBootstrap }) {
  const router = useRouter();
  const [selectedFloorId, setSelectedFloorId] = useState(data.floors[0]?.id ?? "");
  const [editMode, setEditMode] = useState(false);
  const [floorDialogOpen, setFloorDialogOpen] = useState(false);
  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [openingTable, setOpeningTable] = useState<FloorPlanTableDto | null>(null);
  const [actionModal, setActionModal] = useState<{
    mode: "merge" | "transfer";
    table: FloorPlanTableDto;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const activeFloor =
    data.floors.find((f) => f.id === selectedFloorId) ?? data.floors[0] ?? null;
  const activeFloorId = activeFloor?.id ?? null;
  const floorTables = useMemo(
    () => data.tables.filter((t) => !activeFloorId || t.floorId === activeFloorId),
    [data.tables, activeFloorId],
  );
  const layout = useMemo(
    () => layoutFloor(floorTables, { showEmptyEdges: editMode }),
    [floorTables, editMode],
  );
  const { ref: planRef, scale: planScale } = useFitScale(layout.canvasWidth);
  // Phone list follows the reading order of the floor plan.
  const listTables = useMemo(
    () =>
      [...floorTables].sort((a, b) => {
        const pa = layout.byId.get(a.id);
        const pb = layout.byId.get(b.id);
        return (pa?.row ?? 0) - (pb?.row ?? 0) || (pa?.col ?? 0) - (pb?.col ?? 0);
      }),
    [floorTables, layout],
  );
  const nextTableNumber =
    data.tables.reduce((max, t) => Math.max(max, t.tableNumber), 0) + 1;
  const freeCount = data.tables.filter((t) => t.status === "FREE").length;
  const occupiedCount = data.tables.filter(
    (t) => t.status === "OCCUPIED" || t.status === "BILL_REQUESTED",
  ).length;

  function handleSelectTable(table: FloorPlanTableDto) {
    if (editMode) return;
    if (table.status === "MERGED" && table.parentTableId) {
      router.push(`/app/mesas/${table.parentTableId}`);
      return;
    }
    if (table.activeOrderId) {
      router.push(`/app/mesas/${table.id}`);
      return;
    }
    if (!data.permissions.canTakeOrders) {
      toast.error("Tu operador actual no tiene permiso para abrir mesas");
      return;
    }
    setOpeningTable(table);
  }

  async function handleUnmerge(tableId: string) {
    const res = await unmergeTableAction({ tableId });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Mesa separada correctamente");
    router.refresh();
  }

  /** Moves a table by whole grid cells. Dropping onto an occupied cell swaps the two tables. */
  async function handleMoveTable(table: FloorPlanTableDto, dCol: number, dRow: number) {
    if (moving) return;
    const from = layout.byId.get(table.id);
    if (!from) return;
    const col = from.col + dCol;
    const row = from.row + dRow;
    if (!isInsideGrid(col, row)) {
      toast.warning("Ya está en el borde del plano");
      return;
    }
    const other = layout.occupied.get(cellKey(col, row));
    setMoving(true);
    try {
      const requests = [
        updateTableLayoutAction({ tableId: table.id, ...cellToPosition(col, row) }),
      ];
      if (other) {
        requests.push(
          updateTableLayoutAction({
            tableId: other.tableId,
            ...cellToPosition(from.col, from.row),
          }),
        );
      }
      const results = await Promise.all(requests);
      const failed = results.find((r) => !r.ok);
      if (failed && !failed.ok) {
        toast.error(failed.error);
      }
      router.refresh();
    } finally {
      setMoving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel
        plane={2}
        radius="sheet"
        className="flex flex-wrap items-center justify-between gap-3 p-4"
      >
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            Plano espacial de mesas · {data.locationName}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <StatusPill variant="available">{freeCount} libres</StatusPill>
            <StatusPill variant="occupied">{occupiedCount} ocupadas</StatusPill>
            {data.taxZone === "BORDER_8" ? (
              <Badge variant="warning">Frontera 8% activa</Badge>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="primary" size="sm">
            <Link href="/pos">
              <Store className="h-4 w-4" aria-hidden="true" />
              POS Mostrador
            </Link>
          </Button>
          {data.permissions.canManageLayout ? (
            <>
              <Button
                type="button"
                variant={editMode ? "brand" : "glass"}
                size="sm"
                onClick={() => setEditMode((v) => !v)}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                {editMode ? "Listo" : "Editar diseño"}
              </Button>
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() => setTableDialogOpen(true)}
                disabled={data.floors.length === 0}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nueva mesa
              </Button>
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() => setFloorDialogOpen(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nuevo salón
              </Button>
            </>
          ) : null}
        </div>
      </GlassPanel>

      {data.floors.length > 0 ? (
        <div className="flex items-center justify-between gap-3">
          <PillBar
            ariaLabel="Salones del restaurante"
            value={activeFloor?.id ?? ""}
            onValueChange={setSelectedFloorId}
            items={data.floors.map((fl) => ({
              id: fl.id,
              label: fl.name,
              count: data.tables.filter((t) => t.floorId === fl.id).length,
            }))}
          />
        </div>
      ) : null}

      {data.floors.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
          title="Sin salones configurados en esta sucursal"
          description="Crea tu primer salón y agrega mesas para operar el mapa espacial."
          action={
            data.permissions.canManageLayout ? (
              <Button type="button" variant="primary" onClick={() => setFloorDialogOpen(true)}>
                Crear primer salón
              </Button>
            ) : undefined
          }
        />
      ) : floorTables.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
          title={`El salón ${activeFloor?.name ?? ""} aún no tiene mesas`}
          description="Agrega mesas para comenzar a asignar comensales y comandas."
          action={
            data.permissions.canManageLayout ? (
              <Button type="button" variant="primary" onClick={() => setTableDialogOpen(true)}>
                Agregar primera mesa
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <GlassPanel plane={1} radius="window" className="hidden p-4 md:block lg:p-6">
            <div ref={planRef} className="flex min-h-[380px] flex-col overflow-x-auto">
              <div
                className="m-auto"
                style={{
                  width: layout.canvasWidth * planScale,
                  height: layout.canvasHeight * planScale,
                }}
              >
                <div
                  className="relative"
                  style={{
                    width: layout.canvasWidth,
                    height: layout.canvasHeight,
                    transform: planScale < 1 ? `scale(${planScale})` : undefined,
                    transformOrigin: "top left",
                  }}
                >
                  {editMode
                    ? Array.from(
                        { length: layout.maxRow - layout.minRow + 1 },
                        (_, r) => layout.minRow + r,
                      ).flatMap((row) =>
                        Array.from(
                          { length: layout.maxCol - layout.minCol + 1 },
                          (_, c) => layout.minCol + c,
                        )
                          .filter((col) => !layout.occupied.has(cellKey(col, row)))
                          .map((col) => {
                            const { x, y } = cellOrigin(layout, col, row);
                            return (
                              <div
                                key={`slot-${col}-${row}`}
                                aria-hidden="true"
                                className="pointer-events-none absolute rounded-[var(--radius-card)] border border-dashed border-[var(--border-strong,var(--border-subtle))] opacity-70"
                                style={{ left: x, top: y, width: TILE_W, height: TILE_H }}
                              />
                            );
                          }),
                      )
                    : null}
                  {floorTables.map((tbl) => (
                    <FloorTableTile
                      key={tbl.id}
                      table={tbl}
                      placement={layout.byId.get(tbl.id) ?? null}
                      editMode={editMode}
                      canTakeOrders={data.permissions.canTakeOrders}
                      nowMs={nowMs}
                      onSelect={handleSelectTable}
                      onMerge={(t) => setActionModal({ mode: "merge", table: t })}
                      onUnmerge={(id) => void handleUnmerge(id)}
                      onTransfer={(t) => setActionModal({ mode: "transfer", table: t })}
                      onMove={(t, dc, dr) => void handleMoveTable(t, dc, dr)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </GlassPanel>

          <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 md:hidden">
            {listTables.map((tbl) => (
              <FloorTableTile
                key={tbl.id}
                table={tbl}
                editMode={editMode}
                canTakeOrders={data.permissions.canTakeOrders}
                nowMs={nowMs}
                onSelect={handleSelectTable}
                onMerge={(t) => setActionModal({ mode: "merge", table: t })}
                onUnmerge={(id) => void handleUnmerge(id)}
                onTransfer={(t) => setActionModal({ mode: "transfer", table: t })}
                onMove={(t, dc, dr) => void handleMoveTable(t, dc, dr)}
              />
            ))}
          </div>
        </>
      )}

      <CreateFloorDialog open={floorDialogOpen} onOpenChange={setFloorDialogOpen} />
      <CreateTableDialog
        open={tableDialogOpen}
        onOpenChange={setTableDialogOpen}
        floors={data.floors}
        defaultFloorId={activeFloor?.id ?? ""}
        nextTableNumber={nextTableNumber}
        tables={data.tables}
      />
      <OpenTableDialog table={openingTable} onClose={() => setOpeningTable(null)} />
      <MergeOrTransferDialog
        mode={actionModal?.mode ?? null}
        sourceTable={actionModal?.table ?? null}
        tables={data.tables}
        onClose={() => setActionModal(null)}
      />
    </div>
  );
}
