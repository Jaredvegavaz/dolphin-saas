"use client";

import { useEffect, useState } from "react";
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
import type { FloorPlanBootstrap, FloorPlanTableDto } from "./types";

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

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const activeFloor =
    data.floors.find((f) => f.id === selectedFloorId) ?? data.floors[0] ?? null;
  const floorTables = data.tables.filter(
    (t) => !activeFloor || t.floorId === activeFloor.id,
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

  async function handleNudgeTable(table: FloorPlanTableDto, dx: number, dy: number) {
    const nextX = Math.max(0, Math.min(2000, table.posX + dx));
    const nextY = Math.max(0, Math.min(1300, table.posY + dy));
    const res = await updateTableLayoutAction({
      tableId: table.id,
      posX: nextX,
      posY: nextY,
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    router.refresh();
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
          <GlassPanel plane={1} radius="window" className="hidden overflow-auto p-6 md:block">
            <div
              className="relative"
              style={{
                width: activeFloor?.width ?? 960,
                height: activeFloor?.height ?? 560,
              }}
            >
              {floorTables.map((tbl) => (
                <FloorTableTile
                  key={tbl.id}
                  table={tbl}
                  spatial
                  editMode={editMode}
                  canTakeOrders={data.permissions.canTakeOrders}
                  nowMs={nowMs}
                  onSelect={handleSelectTable}
                  onMerge={(t) => setActionModal({ mode: "merge", table: t })}
                  onUnmerge={(id) => void handleUnmerge(id)}
                  onTransfer={(t) => setActionModal({ mode: "transfer", table: t })}
                  onNudge={(t, dx, dy) => void handleNudgeTable(t, dx, dy)}
                />
              ))}
            </div>
          </GlassPanel>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
            {floorTables.map((tbl) => (
              <FloorTableTile
                key={tbl.id}
                table={tbl}
                spatial={false}
                editMode={editMode}
                canTakeOrders={data.permissions.canTakeOrders}
                nowMs={nowMs}
                onSelect={handleSelectTable}
                onMerge={(t) => setActionModal({ mode: "merge", table: t })}
                onUnmerge={(id) => void handleUnmerge(id)}
                onTransfer={(t) => setActionModal({ mode: "transfer", table: t })}
                onNudge={(t, dx, dy) => void handleNudgeTable(t, dx, dy)}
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
