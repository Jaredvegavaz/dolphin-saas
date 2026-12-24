"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LayoutGrid, Plus } from "lucide-react";
import {
  Button,
  EmptyState,
  GlassPanel,
  PillBar,
  toast,
} from "@dolphin/ui";
import { updateTableLayoutAction } from "@/actions/pos-floor";
import { unmergeTableAction } from "@/actions/pos-table-transfer";
import { ScreenHeader, type ScreenAction } from "@/components/screen/ScreenHeader";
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
  const freeCount = floorTables.filter((t) => t.status === "FREE").length;
  const occupiedCount = floorTables.filter(
    (t) => t.status === "OCCUPIED" || t.status === "BILL_REQUESTED",
  ).length;

  const planIcon = <LayoutGrid className="h-4 w-4" aria-hidden="true" />;
  const plusIcon = <Plus className="h-4 w-4" aria-hidden="true" />;
  let headerActions: ScreenAction[] = [];
  if (data.permissions.canManageLayout && data.floors.length > 0) {
    headerActions = editMode
      ? [
          {
            id: "table",
            label: "Nueva mesa",
            icon: plusIcon,
            onSelect: () => setTableDialogOpen(true),
          },
          {
            id: "floor",
            label: "Nuevo salón",
            icon: plusIcon,
            onSelect: () => setFloorDialogOpen(true),
          },
        ]
      : [
          {
            id: "edit",
            label: "Editar plano",
            icon: planIcon,
            onSelect: () => setEditMode(true),
          },
        ];
  }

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
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader
        title={editMode ? "Editar plano" : "Mesas"}
        actions={headerActions}
        primary={
          editMode
            ? {
                label: "Listo",
                icon: <Check className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => setEditMode(false),
              }
            : null
        }
      />

      {data.floors.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PillBar
            ariaLabel="Salones del restaurante"
            value={activeFloor?.id ?? ""}
            onValueChange={setSelectedFloorId}
            items={data.floors.map((fl) => ({ id: fl.id, label: fl.name }))}
          />
          <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
            {editMode
              ? "Usa las flechas para mover cada mesa"
              : `${freeCount} libres · ${occupiedCount} ocupadas`}
          </p>
        </div>
      ) : null}

      {data.floors.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
          title="Sin salones configurados en esta sucursal"
          description="Crea tu primer salón y agrega mesas para operar el plano de mesas."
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
          description="Agrega mesas para comenzar a asignar comensales y pedidos."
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

          <div className="grid grid-cols-2 gap-3 md:hidden">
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
    </GlassPanel>
  );
}
