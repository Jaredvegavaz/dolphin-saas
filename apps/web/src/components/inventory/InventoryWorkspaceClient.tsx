"use client";

import { useMemo, useState } from "react";
import {
  ChefHat,
  ClipboardCheck,
  Flame,
  Package,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Badge,
  GlassPanel,
  PillBar,
  type PillBarItem,
} from "@dolphin/ui";
import { CycleCountsTab } from "./CycleCountsTab";
import { InventoryItemSheet } from "./InventoryItemSheet";
import { KardexDrawer } from "./KardexDrawer";
import { PrepBatchesTab } from "./PrepBatchesTab";
import { RecipesBuilderTab } from "./RecipesBuilderTab";
import { StockAndKardexTab } from "./StockAndKardexTab";
import type { InventoryItemDto, InventoryWorkspaceData } from "./types";
import { WasteLoggerTab } from "./WasteLoggerTab";

type InventoryTabKey = "stock" | "recipes" | "waste" | "counts" | "prep";

export function InventoryWorkspaceClient({
  data,
}: {
  data: InventoryWorkspaceData;
}) {
  const [activeTab, setActiveTab] = useState<InventoryTabKey>("stock");
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItemDto | null>(null);
  const [kardexOpen, setKardexOpen] = useState(false);
  const [kardexItem, setKardexItem] = useState<InventoryItemDto | null>(null);
  const [wastePreselectItemId, setWastePreselectItemId] = useState<string | null>(
    null,
  );

  const summary = useMemo(() => {
    const totalValuationCents = data.items.reduce(
      (acc, it) => acc + it.valuationCents,
      0,
    );
    const lowCount = data.items.filter((it) => it.isLowStock).length;
    const negativeCount = data.items.filter((it) => it.isNegativeStock).length;
    const activeCounts = data.stockCounts.filter(
      (c) => c.state === "COUNTING" || c.state === "REVIEW",
    ).length;
    const openBatches = data.prepBatches.filter(
      (b) => b.state === "DRAFT" || b.state === "CONFIRMED" || b.state === "IN_PROGRESS",
    ).length;
    return {
      totalValuationCents,
      lowCount,
      negativeCount,
      activeCounts,
      openBatches,
    };
  }, [data.items, data.prepBatches, data.stockCounts]);

  const wasteMoves = useMemo(
    () => data.stockMoves.filter((m) => m.kind === "WASTE"),
    [data.stockMoves],
  );

  const tabItems = useMemo<PillBarItem[]>(
    () => [
      {
        id: "stock",
        label: "Existencias y Kardex",
        icon: <Package className="h-4 w-4" aria-hidden="true" />,
        count: data.items.length,
      },
      {
        id: "recipes",
        label: "Recetas y Escandallos",
        icon: <ChefHat className="h-4 w-4" aria-hidden="true" />,
        count: data.recipes.length,
      },
      {
        id: "waste",
        label: "Mermas",
        icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
        count: wasteMoves.length,
      },
      {
        id: "counts",
        label: "Conteos Físicos",
        icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
        count: summary.activeCounts || undefined,
      },
      {
        id: "prep",
        label: "Producción (Sub-recetas)",
        icon: <Flame className="h-4 w-4" aria-hidden="true" />,
        count: summary.openBatches || undefined,
      },
    ],
    [
      data.items.length,
      data.recipes.length,
      summary.activeCounts,
      summary.openBatches,
      wasteMoves.length,
    ],
  );

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Inventario y Escandallos
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Valuación AVCO, kardex en tiempo real, mermas, conteos ciegos y producción para{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                {data.branchName}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="available" size="md" dot>
              Valuación {formatCentsToMxn(summary.totalValuationCents)}
            </Badge>
            <Badge
              variant={summary.lowCount > 0 ? "warning" : "neutral"}
              size="md"
              dot
            >
              {summary.lowCount} stock bajo
            </Badge>
            {summary.negativeCount > 0 ? (
              <Badge variant="danger" size="md" dot>
                {summary.negativeCount} negativos
              </Badge>
            ) : null}
          </div>
        </div>

        {!data.canManageInventory ? (
          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center gap-3 p-3.5 text-sm text-[var(--ink-secondary)]"
          >
            <ShieldAlert
              className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <span>
              {data.canOperateFloor
                ? "Modo operativo: puedes registrar mermas, capturar conteos ciegos y completar lotes de producción. La edición de insumos, escandallos y aprobación de conteos requiere rol Gerente."
                : "Vista de solo lectura. Solicita permisos de cocina, caja o gerencia para operar el inventario."}
            </span>
          </GlassPanel>
        ) : null}

        <PillBar
          items={tabItems}
          value={activeTab}
          onValueChange={(id) => setActiveTab(id as InventoryTabKey)}
          ariaLabel="Secciones del espacio de inventario"
        />

        {activeTab === "stock" ? (
          <StockAndKardexTab
            items={data.items}
            zones={data.internalZones}
            canManageInventory={data.canManageInventory}
            canOperateFloor={data.canOperateFloor}
            onOpenCreateItem={() => {
              setEditingItem(null);
              setItemSheetOpen(true);
            }}
            onOpenEditItem={(item) => {
              setEditingItem(item);
              setItemSheetOpen(true);
            }}
            onOpenKardex={(item) => {
              setKardexItem(item);
              setKardexOpen(true);
            }}
            onQuickWaste={(item) => {
              setWastePreselectItemId(item.id);
              setActiveTab("waste");
            }}
          />
        ) : null}

        {activeTab === "recipes" ? (
          <RecipesBuilderTab
            recipes={data.recipes}
            items={data.items}
            menuItems={data.menuItems}
            uoms={data.uoms}
            canManageInventory={data.canManageInventory}
          />
        ) : null}

        {activeTab === "waste" ? (
          <WasteLoggerTab
            items={data.items}
            zones={data.internalZones}
            uoms={data.uoms}
            wasteReasons={data.wasteReasons}
            wasteMoves={wasteMoves}
            timezone={data.branchTimezone}
            canOperateFloor={data.canOperateFloor}
            preselectedItemId={wastePreselectItemId}
          />
        ) : null}

        {activeTab === "counts" ? (
          <CycleCountsTab
            sessions={data.stockCounts}
            items={data.items}
            zones={data.internalZones}
            uoms={data.uoms}
            timezone={data.branchTimezone}
            canManageInventory={data.canManageInventory}
            canOperateFloor={data.canOperateFloor}
          />
        ) : null}

        {activeTab === "prep" ? (
          <PrepBatchesTab
            recipes={data.recipes}
            batches={data.prepBatches}
            items={data.items}
            zones={data.internalZones}
            uoms={data.uoms}
            timezone={data.branchTimezone}
            canOperateFloor={data.canOperateFloor}
            onGoToRecipes={() => setActiveTab("recipes")}
          />
        ) : null}
      </GlassPanel>

      <InventoryItemSheet
        open={itemSheetOpen}
        onOpenChange={setItemSheetOpen}
        item={editingItem}
        uoms={data.uoms}
        zones={data.internalZones}
        menuItems={data.menuItems}
      />

      <KardexDrawer
        open={kardexOpen}
        onOpenChange={setKardexOpen}
        item={kardexItem}
        moves={data.stockMoves}
        timezone={data.branchTimezone}
      />
    </div>
  );
}
