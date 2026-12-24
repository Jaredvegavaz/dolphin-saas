"use client";

import { useMemo, useState } from "react";
import { Flame, History, Plus, Trash2 } from "lucide-react";
import { GlassPanel, PillBar, type PillBarItem } from "@dolphin/ui";
import { ScreenHeader, type ScreenAction } from "@/components/screen/ScreenHeader";
import { CountsTab } from "./CountsTab";
import { InventoryItemSheet } from "./InventoryItemSheet";
import { isOpenBatch, isOpenCount } from "./inventory-utils";
import { ItemDetailSheet } from "./ItemDetailSheet";
import { KardexDrawer, type MoveKindFilter } from "./KardexDrawer";
import { NewCountSheet } from "./NewCountSheet";
import { PrepSheet } from "./PrepSheet";
import { NEW_RECIPE, RecipesTab } from "./RecipesTab";
import { StockListTab } from "./StockListTab";
import type { InventoryWorkspaceData } from "./types";
import { WasteSheet } from "./WasteSheet";

type InventoryTab = "stock" | "recipes" | "counts";
type InventorySheet = "item" | "edit" | "moves" | "waste" | "prep" | "count";

export function InventoryWorkspaceClient({ data }: { data: InventoryWorkspaceData }) {
  const { canManageInventory, canOperateFloor } = data;
  const [tab, setTab] = useState<InventoryTab>("stock");
  const [sheet, setSheet] = useState<InventorySheet | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [moveKind, setMoveKind] = useState<MoveKindFilter>("ALL");
  const [recipeKey, setRecipeKey] = useState<string | null>(null);
  const [countId, setCountId] = useState<string | null>(null);

  const item = data.items.find((it) => it.id === itemId) ?? null;
  const wasteMoves = useMemo(
    () => data.stockMoves.filter((move) => move.kind === "WASTE"),
    [data.stockMoves],
  );
  const openCounts = data.stockCounts.filter((count) => isOpenCount(count.state)).length;
  const openBatches = data.prepBatches.filter((batch) => isOpenBatch(batch.state)).length;

  function openSheet(next: InventorySheet, nextItemId: string | null = null) {
    setItemId(nextItemId);
    setSheet(next);
  }

  function openMoves(kind: MoveKindFilter, nextItemId: string | null = null) {
    setMoveKind(kind);
    openSheet("moves", nextItemId);
  }

  function selectTab(next: InventoryTab) {
    setTab(next);
    setRecipeKey(null);
    setCountId(null);
  }

  const sheetProps = (id: InventorySheet) => ({
    open: sheet === id,
    onOpenChange: (open: boolean) => setSheet(open ? id : null),
  });

  const tabs: PillBarItem[] = [
    { id: "stock", label: "Existencias" },
    { id: "recipes", label: "Recetas" },
    { id: "counts", label: "Conteos", count: openCounts || undefined },
  ];

  const plus = <Plus className="h-4 w-4" aria-hidden="true" />;
  const waste: ScreenAction = {
    id: "waste",
    label: "Registrar merma",
    icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
    onSelect: () => openSheet("waste"),
  };
  const isRecordOpen = recipeKey !== null || countId !== null;
  const wasteIsPrimary = tab === "stock" && !canManageInventory && canOperateFloor;

  // An opened recipe or count has its own main button, so the header steps back.
  const primary = isRecordOpen
    ? null
    : tab === "stock"
      ? canManageInventory
        ? { label: "Nuevo insumo", icon: plus, onSelect: () => openSheet("edit") }
        : canOperateFloor
          ? waste
          : null
      : tab === "recipes"
        ? canManageInventory
          ? { label: "Nueva receta", icon: plus, onSelect: () => setRecipeKey(NEW_RECIPE) }
          : null
        : canOperateFloor
          ? { label: "Nuevo conteo", icon: plus, onSelect: () => openSheet("count") }
          : null;

  const actions: ScreenAction[] = [
    ...(canOperateFloor && !wasteIsPrimary ? [waste] : []),
    {
      id: "prep",
      label: "Producción",
      icon: <Flame className="h-4 w-4" aria-hidden="true" />,
      onSelect: () => openSheet("prep"),
      count: openBatches,
    },
    {
      id: "moves",
      label: "Ver movimientos",
      icon: <History className="h-4 w-4" aria-hidden="true" />,
      onSelect: () => openMoves("ALL"),
      menuOnly: true,
    },
  ];

  return (
    <>
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
        <ScreenHeader title="Inventario" primary={primary} actions={actions} />

        <PillBar
          items={tabs}
          value={tab}
          onValueChange={(id) => selectTab(id as InventoryTab)}
          ariaLabel="Secciones de Inventario"
          className="self-start"
        />

        {!canManageInventory ? (
          <p className="text-sm text-[var(--ink-secondary)]">
            {canOperateFloor
              ? "Los insumos, las recetas y los ajustes de conteo los cambia un gerente."
              : "Solo puedes consultar. Pide a un gerente si necesitas registrar algo."}
          </p>
        ) : null}

        {tab === "stock" ? (
          <StockListTab
            items={data.items}
            zones={data.internalZones}
            onOpenItem={(id) => openSheet("item", id)}
          />
        ) : null}

        {tab === "recipes" ? (
          <RecipesTab
            recipes={data.recipes}
            items={data.items}
            menuItems={data.menuItems}
            uoms={data.uoms}
            canManageInventory={canManageInventory}
            openKey={recipeKey}
            onOpenKeyChange={setRecipeKey}
          />
        ) : null}

        {tab === "counts" ? (
          <CountsTab
            sessions={data.stockCounts}
            items={data.items}
            uoms={data.uoms}
            timezone={data.branchTimezone}
            canManageInventory={canManageInventory}
            canOperateFloor={canOperateFloor}
            openSessionId={countId}
            onOpenSessionChange={setCountId}
          />
        ) : null}
      </GlassPanel>

      <ItemDetailSheet
        {...sheetProps("item")}
        item={item}
        moves={data.stockMoves}
        timezone={data.branchTimezone}
        canManageInventory={canManageInventory}
        canOperateFloor={canOperateFloor}
        onEdit={() => setSheet("edit")}
        onWaste={() => setSheet("waste")}
        onOpenMoves={() => openMoves("ALL", itemId)}
      />
      <InventoryItemSheet
        {...sheetProps("edit")}
        item={item}
        uoms={data.uoms}
        zones={data.internalZones}
        menuItems={data.menuItems}
      />
      <KardexDrawer
        key={`${itemId ?? "all"}:${moveKind}`}
        {...sheetProps("moves")}
        item={item}
        initialKind={moveKind}
        moves={data.stockMoves}
        timezone={data.branchTimezone}
      />
      <WasteSheet
        {...sheetProps("waste")}
        items={data.items}
        zones={data.internalZones}
        uoms={data.uoms}
        wasteReasons={data.wasteReasons}
        wasteMoves={wasteMoves}
        timezone={data.branchTimezone}
        canOperateFloor={canOperateFloor}
        preselectedItemId={itemId}
        onOpenHistory={() => openMoves("WASTE")}
      />
      <PrepSheet
        {...sheetProps("prep")}
        recipes={data.recipes}
        batches={data.prepBatches}
        items={data.items}
        zones={data.internalZones}
        uoms={data.uoms}
        timezone={data.branchTimezone}
        canOperateFloor={canOperateFloor}
        onGoToRecipes={() => {
          setSheet(null);
          selectTab("recipes");
        }}
      />
      <NewCountSheet
        {...sheetProps("count")}
        zones={data.internalZones}
        onCreated={(id) => {
          setSheet(null);
          setCountId(id);
        }}
      />
    </>
  );
}
