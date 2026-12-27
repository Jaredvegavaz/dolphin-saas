"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LayoutGrid, Plus } from "lucide-react";
import {
  Button,
  EmptyState,
  GlassPanel,
  PillBar,
  cn,
  toast,
} from "@dolphin/ui";
import { updateTableLayoutAction } from "@/actions/pos-floor";
import { ScreenHeader, type ScreenAction } from "@/components/screen/ScreenHeader";
import { MergeTableDialog, OpenTableDialog, SplitTableDialog } from "./FloorPlanActionDialogs";
import { CreateFloorDialog, CreateTableDialog } from "./FloorPlanDialogs";
import { FloorPlanEditor } from "./FloorPlanEditor";
import { FloorTableTile } from "./FloorTableTile";
import {
  cellKey,
  cellToPosition,
  compactLayout,
  layoutFloor,
  type GridCell,
} from "./floor-layout";
import type { FloorPlanBootstrap, FloorPlanTableDto } from "./types";
import { useFitScale } from "./use-fit-scale";

/** Never shrink the plan below this: smaller than ~70% the tile text stops being legible. */
const MIN_PLAN_SCALE = 0.7;

/** Beyond this many tables side by side, a phone shows them as a list. */
const MAX_PHONE_COLS = 3;

function countWords(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function FloorPlanClient({ data }: { data: FloorPlanBootstrap }) {
  const router = useRouter();
  const [selectedFloorId, setSelectedFloorId] = useState(data.floors[0]?.id ?? "");
  const [editMode, setEditMode] = useState(false);
  const [floorDialogOpen, setFloorDialogOpen] = useState(false);
  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [openingTable, setOpeningTable] = useState<FloorPlanTableDto | null>(null);
  const [mergingTable, setMergingTable] = useState<FloorPlanTableDto | null>(null);
  const [joinedTable, setJoinedTable] = useState<FloorPlanTableDto | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  // Moved tables show in their new place at once, before the server answers.
  const [moved, setMoved] = useState<ReadonlyMap<string, GridCell>>(new Map());
  const [savingMoves, setSavingMoves] = useState(0);
  const [seenTables, setSeenTables] = useState(data.tables);
  if (seenTables !== data.tables) {
    setSeenTables(data.tables);
    if (savingMoves === 0) setMoved(new Map());
  }

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const activeFloor =
    data.floors.find((f) => f.id === selectedFloorId) ?? data.floors[0] ?? null;
  const activeFloorId = activeFloor?.id ?? null;
  const floorTables = useMemo(
    () =>
      data.tables
        .filter((t) => !activeFloorId || t.floorId === activeFloorId)
        .map((t) => {
          const cell = moved.get(t.id);
          return cell ? { ...t, ...cellToPosition(cell.col, cell.row) } : t;
        }),
    [data.tables, activeFloorId, moved],
  );
  const layout = useMemo(() => layoutFloor(floorTables), [floorTables]);
  const phoneLayout = useMemo(() => compactLayout(layout), [layout]);
  const phoneKeepsPlan = phoneLayout.cols <= MAX_PHONE_COLS;
  const { ref: planRef, scale: planScale } = useFitScale(layout.canvasWidth, MIN_PLAN_SCALE);
  // Read by a screen reader, and listed on a phone, from left to right and top to bottom.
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
            menuOnly: true,
            onSelect: () => setEditMode(true),
          },
        ];
  }

  function handleSelectTable(table: FloorPlanTableDto) {
    if (table.status === "MERGED" && table.parentTableId) {
      setJoinedTable(table);
      return;
    }
    if (table.activeOrderId) {
      router.push(`/pos?tableId=${table.id}`);
      return;
    }
    if (!data.permissions.canTakeOrders) {
      toast.error("Tu puesto no permite abrir mesas");
      return;
    }
    setOpeningTable(table);
  }

  /** Puts a table in a place of the plan. If another table is there, they swap. */
  async function handleMoveTable(tableId: string, to: GridCell) {
    const from = layout.byId.get(tableId);
    if (!from) return;
    const other = layout.occupied.get(cellKey(to.col, to.row));
    const changes: Array<readonly [string, GridCell]> = [[tableId, to]];
    if (other && other.tableId !== tableId) {
      changes.push([other.tableId, { col: from.col, row: from.row }]);
    }
    setMoved((current) => new Map([...current, ...changes]));
    setSavingMoves((count) => count + 1);
    try {
      const results = await Promise.all(
        changes.map(([id, cell]) =>
          updateTableLayoutAction({ tableId: id, ...cellToPosition(cell.col, cell.row) }),
        ),
      );
      const failed = results.find((r) => !r.ok);
      if (failed && !failed.ok) {
        toast.error(failed.error);
        setMoved(new Map());
      }
    } catch {
      toast.error("No pudimos guardar el lugar de la mesa. Revisa tu internet.");
      setMoved(new Map());
    } finally {
      setSavingMoves((count) => count - 1);
      router.refresh();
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
            : data.permissions.canManageLayout && floorTables.length > 0
              ? { label: "Nueva mesa", icon: plusIcon, onSelect: () => setTableDialogOpen(true) }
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
          {editMode ? null : (
            <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
              {countWords(freeCount, "libre")}, {countWords(occupiedCount, "ocupada")}
            </p>
          )}
        </div>
      ) : null}

      {data.floors.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
          title="Todavía no hay mesas"
          description="Crea tu salón y agrega las mesas que tienes."
          action={
            data.permissions.canManageLayout ? (
              <Button type="button" variant="primary" onClick={() => setFloorDialogOpen(true)}>
                Crear salón
              </Button>
            ) : undefined
          }
        />
      ) : floorTables.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
          title={`El salón ${activeFloor?.name ?? ""} aún no tiene mesas`}
          description="Agrega las mesas que tienes en este salón."
          action={
            data.permissions.canManageLayout ? (
              <Button type="button" variant="primary" onClick={() => setTableDialogOpen(true)}>
                Agregar primera mesa
              </Button>
            ) : undefined
          }
        />
      ) : editMode ? (
        <FloorPlanEditor
          key={activeFloorId}
          tables={floorTables}
          onMove={(tableId, to) => void handleMoveTable(tableId, to)}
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
                  {floorTables.map((tbl) => (
                    <FloorTableTile
                      key={tbl.id}
                      table={tbl}
                      placement={layout.byId.get(tbl.id) ?? null}
                      nowMs={nowMs}
                      onSelect={handleSelectTable}
                    />
                  ))}
                </div>
              </div>
            </div>
          </GlassPanel>

          <div
            className={cn(
              "grid md:hidden",
              phoneKeepsPlan && phoneLayout.cols === 3 ? "grid-cols-3 gap-2" : "grid-cols-2 gap-3",
            )}
          >
            {listTables.map((tbl) => (
              <FloorTableTile
                key={tbl.id}
                table={tbl}
                narrow={phoneKeepsPlan && phoneLayout.cols === 3}
                gridCell={phoneKeepsPlan ? phoneLayout.byId.get(tbl.id) : undefined}
                nowMs={nowMs}
                onSelect={handleSelectTable}
              />
            ))}
          </div>
        </>
      )}

      <CreateFloorDialog open={floorDialogOpen} onOpenChange={setFloorDialogOpen} />
      <CreateTableDialog
        // Each new table starts from the next free number.
        key={`${activeFloorId}:${nextTableNumber}`}
        open={tableDialogOpen}
        onOpenChange={setTableDialogOpen}
        floors={data.floors}
        defaultFloorId={activeFloor?.id ?? ""}
        nextTableNumber={nextTableNumber}
        tables={data.tables}
      />
      <OpenTableDialog
        table={openingTable}
        canMerge={data.tables.length > 1}
        onMerge={(table) => {
          setOpeningTable(null);
          setMergingTable(table);
        }}
        onClose={() => setOpeningTable(null)}
      />
      <MergeTableDialog
        table={mergingTable}
        tables={data.tables}
        onClose={() => setMergingTable(null)}
      />
      <SplitTableDialog table={joinedTable} onClose={() => setJoinedTable(null)} />
    </GlassPanel>
  );
}
