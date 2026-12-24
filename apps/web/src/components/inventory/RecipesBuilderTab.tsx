"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { RecipeMode } from "@dolphin/db";
import { formatCentsToMxn } from "@dolphin/domain";
import { Badge, Button, GlassPanel, Input } from "@dolphin/ui";
import { formatQty } from "./inventory-utils";
import { RecipeEditorPanel, type RecipeEditorSeed } from "./RecipeEditorPanel";
import type {
  InventoryItemDto,
  MenuItemChoiceDto,
  RecipeDto,
  UomDto,
} from "./types";

interface RecipesBuilderTabProps {
  recipes: RecipeDto[];
  items: InventoryItemDto[];
  menuItems: MenuItemChoiceDto[];
  uoms: UomDto[];
  canManageInventory: boolean;
}

function buildSeedFromRecipe(recipe: RecipeDto): RecipeEditorSeed {
  return {
    recipeId: recipe.id,
    mode: recipe.mode,
    name: recipe.name,
    menuItemId: recipe.menuItemId ?? "",
    outputInventoryItemId: recipe.outputInventoryItemId ?? "",
    outputQty: formatQty(recipe.outputQty, 2),
    outputUomId: recipe.outputUomId,
    batchYieldPct: formatQty(recipe.batchYieldPct, 2),
    prepMinutes: String(recipe.prepMinutes),
    notes: recipe.notes ?? "",
    lines: recipe.lines.map((l, idx) => ({
      clientKey: l.id || `line-${idx}`,
      id: l.id,
      componentItemId: l.componentItemId,
      netQty: formatQty(l.netQty, 4),
      yieldPct: formatQty(l.yieldPct, 2),
      uomId: l.uomId,
      isOptional: l.isOptional,
    })),
  };
}

export function RecipesBuilderTab({
  recipes,
  items,
  menuItems,
  uoms,
  canManageInventory,
}: RecipesBuilderTabProps) {
  const activeItems = useMemo(() => items.filter((it) => it.isActive), [items]);
  const prepItems = useMemo(
    () => activeItems.filter((it) => it.isPrepBatch),
    [activeItems],
  );
  const defaultPiezaId =
    uoms.find((u) => u.symbol === "pieza")?.id ?? uoms[0]?.id ?? "";
  const defaultGramId =
    uoms.find((u) => u.symbol === "g")?.id ?? uoms[0]?.id ?? "";

  const [targetFilter, setTargetFilter] = useState<RecipeMode>("BACKFLUSH_ON_SALE");
  const [search, setSearch] = useState("");
  const [selectionKey, setSelectionKey] = useState<string>(
    recipes[0] ? `recipe:${recipes[0].id}` : "new:default",
  );
  const [editorSeed, setEditorSeed] = useState<RecipeEditorSeed>(() => {
    if (recipes[0]) return buildSeedFromRecipe(recipes[0]);
    const firstComp = activeItems[0];
    return {
      mode: "BACKFLUSH_ON_SALE",
      name: menuItems[0] ? `Escandallo ${menuItems[0].name}` : "Nuevo escandallo",
      menuItemId: menuItems[0]?.id ?? "",
      outputInventoryItemId: prepItems[0]?.id ?? "",
      outputQty: "1",
      outputUomId: defaultPiezaId,
      batchYieldPct: "100",
      prepMinutes: "10",
      notes: "",
      lines: firstComp
        ? [
            {
              clientKey: "init-0",
              componentItemId: firstComp.id,
              netQty: "100",
              yieldPct: "100",
              uomId: firstComp.stockUomId || defaultGramId,
              isOptional: false,
            },
          ]
        : [],
    };
  });

  const filteredRecipes = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (r.mode !== targetFilter) return false;
      if (!needle) return true;
      return `${r.name} ${r.menuItemName ?? ""} ${r.outputInventoryItemName ?? ""}`
        .toLowerCase()
        .includes(needle);
    });
  }, [recipes, search, targetFilter]);

  const unlinkedDishes = useMemo(() => {
    const linked = new Set(recipes.map((r) => r.menuItemId).filter(Boolean));
    const needle = search.trim().toLowerCase();
    return menuItems.filter((m) => {
      if (linked.has(m.id)) return false;
      if (!needle) return true;
      return `${m.name} ${m.sku ?? ""}`.toLowerCase().includes(needle);
    });
  }, [menuItems, recipes, search]);

  const unlinkedPreps = useMemo(() => {
    const linked = new Set(
      recipes.map((r) => r.outputInventoryItemId).filter(Boolean),
    );
    const needle = search.trim().toLowerCase();
    return prepItems.filter((p) => {
      if (linked.has(p.id)) return false;
      if (!needle) return true;
      return `${p.name} ${p.sku ?? ""}`.toLowerCase().includes(needle);
    });
  }, [prepItems, recipes, search]);

  function selectExistingRecipe(recipe: RecipeDto) {
    setSelectionKey(`recipe:${recipe.id}`);
    setEditorSeed(buildSeedFromRecipe(recipe));
  }

  function startNewForMenuDish(dish: MenuItemChoiceDto) {
    const existing = recipes.find((r) => r.menuItemId === dish.id);
    if (existing) {
      selectExistingRecipe(existing);
      return;
    }
    const firstComp = activeItems[0];
    setSelectionKey(`dish:${dish.id}`);
    setEditorSeed({
      mode: "BACKFLUSH_ON_SALE",
      name: `Escandallo ${dish.name}`,
      menuItemId: dish.id,
      outputInventoryItemId: "",
      outputQty: "1",
      outputUomId: defaultPiezaId,
      batchYieldPct: "100",
      prepMinutes: "8",
      notes: "",
      lines: firstComp
        ? [
            {
              clientKey: `dish-${dish.id}-0`,
              componentItemId: firstComp.id,
              netQty: "100",
              yieldPct: "100",
              uomId: firstComp.stockUomId,
              isOptional: false,
            },
          ]
        : [],
    });
  }

  function startNewForPrepItem(prepItem: InventoryItemDto) {
    const existing = recipes.find((r) => r.outputInventoryItemId === prepItem.id);
    if (existing) {
      selectExistingRecipe(existing);
      return;
    }
    const firstComp =
      activeItems.find((it) => it.id !== prepItem.id) ?? activeItems[0];
    setSelectionKey(`prep:${prepItem.id}`);
    setEditorSeed({
      mode: "BATCH_PREP",
      name: `Sub-receta ${prepItem.name}`,
      menuItemId: "",
      outputInventoryItemId: prepItem.id,
      outputQty: "1",
      outputUomId: prepItem.stockUomId,
      batchYieldPct: "100",
      prepMinutes: "20",
      notes: "",
      lines: firstComp
        ? [
            {
              clientKey: `prep-${prepItem.id}-0`,
              componentItemId: firstComp.id,
              netQty: "500",
              yieldPct: "100",
              uomId: firstComp.stockUomId,
              isOptional: false,
            },
          ]
        : [],
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-col gap-3 p-4 lg:col-span-4"
      >
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={targetFilter === "BACKFLUSH_ON_SALE" ? "brand" : "glass"}
            className="flex-1"
            onClick={() => setTargetFilter("BACKFLUSH_ON_SALE")}
          >
            Platillos
          </Button>
          <Button
            type="button"
            size="sm"
            variant={targetFilter === "BATCH_PREP" ? "brand" : "glass"}
            className="flex-1"
            onClick={() => setTargetFilter("BATCH_PREP")}
          >
            Sub-recetas
          </Button>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar receta o platillo..."
            aria-label="Buscar receta o platillo"
            className="pl-10"
          />
        </div>

        <div className="flex max-h-[560px] flex-col gap-2 overflow-y-auto pr-1">
          {filteredRecipes.map((r) => {
            const selected = selectionKey === `recipe:${r.id}`;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => selectExistingRecipe(r)}
                className={
                  selected
                    ? "spatial-focus-ring flex min-h-11 shrink-0 flex-col gap-1 rounded-[var(--radius-control)] border border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] p-3 text-left"
                    : "spatial-focus-ring spatial-hover-surface flex min-h-11 shrink-0 flex-col gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-input)] p-3 text-left"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                    {r.name}
                  </span>
                  <Badge variant="available">{r.lines.length} ing.</Badge>
                </div>
                <span className="text-xs text-[var(--ink-secondary)]">
                  {r.menuItemName ?? r.outputInventoryItemName ?? "Sin vínculo"}
                </span>
              </button>
            );
          })}

          {targetFilter === "BACKFLUSH_ON_SALE" && unlinkedDishes.length > 0 ? (
            <div className="mt-2 flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                Platillos sin escandallo ({unlinkedDishes.length})
              </span>
              {unlinkedDishes.slice(0, 12).map((dish) => (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => startNewForMenuDish(dish)}
                  className="spatial-focus-ring spatial-hover-surface flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-control)] border border-dashed border-[var(--border-subtle)] px-3 py-2 text-left text-sm"
                >
                  <span className="truncate text-[var(--ink-primary)]">{dish.name}</span>
                  <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
                    {formatCentsToMxn(dish.basePriceCents)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {targetFilter === "BATCH_PREP" && unlinkedPreps.length > 0 ? (
            <div className="mt-2 flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                Sub-recetas sin fórmula ({unlinkedPreps.length})
              </span>
              {unlinkedPreps.map((prep) => (
                <button
                  key={prep.id}
                  type="button"
                  onClick={() => startNewForPrepItem(prep)}
                  className="spatial-focus-ring spatial-hover-surface flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-control)] border border-dashed border-[var(--border-subtle)] px-3 py-2 text-left text-sm"
                >
                  <span className="truncate text-[var(--ink-primary)]">{prep.name}</span>
                  <Badge variant="occupied">Crear</Badge>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </GlassPanel>

      <RecipeEditorPanel
        key={selectionKey}
        initialSeed={editorSeed}
        recipes={recipes}
        activeItems={activeItems}
        prepItems={prepItems}
        menuItems={menuItems}
        uoms={uoms}
        canManageInventory={canManageInventory}
        onSavedRecipeId={(recipeId) => setSelectionKey(`recipe:${recipeId}`)}
      />
    </div>
  );
}
