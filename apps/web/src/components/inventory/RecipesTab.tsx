"use client";

import { useMemo, useState } from "react";
import { ChefHat } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import { EmptyState, StatusPill } from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { RecipeEditorPanel } from "./RecipeEditorPanel";
import {
  buildRecipeRows,
  buildRecipeSeed,
  filterRecipeRows,
  type RecipeFilter,
} from "./recipe-rows";
import type { InventoryItemDto, MenuItemChoiceDto, RecipeDto, UomDto } from "./types";

const GRID = "md:grid-cols-[minmax(0,1fr)_7rem_7rem_5rem_9rem_1rem]";
export const NEW_RECIPE = "new";

interface RecipesTabProps {
  recipes: RecipeDto[];
  items: InventoryItemDto[];
  menuItems: MenuItemChoiceDto[];
  uoms: UomDto[];
  canManageInventory: boolean;
  /** Opened row key, `NEW_RECIPE`, or null for the list. */
  openKey: string | null;
  onOpenKeyChange: (key: string | null) => void;
}

export function RecipesTab({
  recipes,
  items,
  menuItems,
  uoms,
  canManageInventory,
  openKey,
  onOpenKeyChange,
}: RecipesTabProps) {
  const [filter, setFilter] = useState<RecipeFilter>("all");
  const [search, setSearch] = useState("");

  const activeItems = useMemo(() => items.filter((item) => item.isActive), [items]);
  const allRows = useMemo(
    () => buildRecipeRows({ recipes, items, menuItems, uoms }),
    [items, menuItems, recipes, uoms],
  );
  const rows = filterRecipeRows(allRows, filter, search);
  const openRow = allRows.find((row) => row.key === openKey) ?? null;

  if (openRow || openKey === NEW_RECIPE) {
    return (
      <RecipeEditorPanel
        key={openKey}
        initialSeed={buildRecipeSeed(openRow, activeItems, uoms)}
        recipes={recipes}
        activeItems={activeItems}
        prepItems={activeItems.filter((item) => item.isPrepBatch)}
        menuItems={menuItems}
        uoms={uoms}
        canManageInventory={canManageInventory}
        onClose={() => onOpenKeyChange(null)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ListToolbar
        itemCount={allRows.length}
        search={{ value: search, label: "Buscar receta", onChange: setSearch }}
        filters={[
          {
            id: "recipes",
            label: "Mostrar",
            value: filter,
            defaultValue: "all",
            options: [
              { value: "all", label: "Todas" },
              { value: "dishes", label: "Platillos" },
              { value: "preps", label: "Preparaciones" },
              {
                value: "review",
                label: "Costo por revisar",
                count: filterRecipeRows(allRows, "review", "").length,
              },
              {
                value: "missing",
                label: "Sin receta",
                count: filterRecipeRows(allRows, "missing", "").length,
              },
            ],
            onChange: (value) => setFilter(value as RecipeFilter),
          },
        ]}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="h-6 w-6" aria-hidden="true" />}
          title={allRows.length === 0 ? "Aún no hay platillos" : "Ninguna receta coincide"}
          description={
            allRows.length === 0
              ? "Agrega platillos en Menú y aquí podrás armar su receta."
              : "Cambia la búsqueda o quita los filtros."
          }
        />
      ) : (
        <RowList
          label="Recetas"
          gridClassName={GRID}
          columns={[
            { label: "Platillo o preparación" },
            { label: "Costo", align: "right" },
            { label: "Precio", align: "right" },
            { label: "Costo %", align: "right" },
            { label: "Estado" },
          ]}
        >
          {rows.map((row) => (
            <RowButton
              key={row.key}
              gridClassName={GRID}
              title={row.title}
              subtitle={
                <>
                  {row.kind === "dish" ? "Platillo" : "Preparación"}
                  {row.recipe
                    ? ` · ${row.recipe.lines.length} ${row.recipe.lines.length === 1 ? "ingrediente" : "ingredientes"}`
                    : ""}
                </>
              }
              onOpen={() => onOpenKeyChange(row.key)}
            >
              <span className="tabular-nums hidden text-right text-sm text-[var(--ink-primary)] md:block">
                {row.costCents !== null ? formatCentsToMxn(row.costCents) : "—"}
              </span>
              <span className="tabular-nums hidden text-right text-sm text-[var(--ink-secondary)] md:block">
                {row.priceCents !== null ? formatCentsToMxn(row.priceCents) : "—"}
              </span>
              <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                {row.foodCostPct !== null ? (
                  `${row.foodCostPct.toFixed(1)}%`
                ) : (
                  <span className="hidden md:inline">—</span>
                )}
              </span>
              <span>
                <StatusPill variant={row.status.variant}>{row.status.label}</StatusPill>
              </span>
            </RowButton>
          ))}
        </RowList>
      )}
    </div>
  );
}
