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
  type RecipeRow,
} from "./recipe-rows";
import type { InventoryItemDto, MenuItemChoiceDto, RecipeDto, UomDto } from "./types";

const GRID = "md:grid-cols-[minmax(0,1fr)_9rem_10rem_1rem]";
export const NEW_RECIPE = "new";

function describeCost({ costCents, lacksCost, priceCents, recipe }: RecipeRow): string {
  if (costCents === null) return "Abre la receta para revisarla";
  if (lacksCost) return "Registra la compra de sus ingredientes para saber cuánto cuesta";
  const cost = `Te cuesta ${formatCentsToMxn(costCents)}`;
  if (priceCents !== null) return `${cost}, lo vendes en ${formatCentsToMxn(priceCents)}`;
  return recipe ? `${cost} cada ${recipe.outputUomSymbol}` : cost;
}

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
  const written = rows.filter((row) => row.recipe !== null);
  const missing = rows.filter((row) => row.recipe === null);
  const openRow = allRows.find((row) => row.key === openKey) ?? null;

  if (openRow || openKey === NEW_RECIPE) {
    return (
      <RecipeEditorPanel
        key={openKey}
        initialSeed={buildRecipeSeed(openRow, uoms)}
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
        <>
          {written.length > 0 ? (
            <RowList label="Recetas">
              {written.map((row) => (
                <RowButton
                  key={row.key}
                  gridClassName={GRID}
                  title={row.title}
                  subtitle={describeCost(row)}
                  onOpen={() => onOpenKeyChange(row.key)}
                >
                  <span>
                    {row.status.variant === "available" ? null : (
                      <StatusPill variant={row.status.variant}>{row.status.label}</StatusPill>
                    )}
                  </span>
                  <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                    {row.priceCents !== null && row.costCents !== null && !row.lacksCost
                      ? `Te quedan ${formatCentsToMxn(row.priceCents - row.costCents)}`
                      : ""}
                  </span>
                </RowButton>
              ))}
            </RowList>
          ) : null}
          {missing.length > 0 ? (
            <section aria-labelledby="missing-recipes" className="flex flex-col gap-2">
              <h2
                id="missing-recipes"
                className="text-base font-semibold text-[var(--ink-primary)]"
              >
                Les falta su receta
              </h2>
              <RowList label="Sin receta">
                {missing.map((row) => (
                  <RowButton
                    key={row.key}
                    gridClassName="md:grid-cols-[minmax(0,1fr)_1rem]"
                    title={row.title}
                    onOpen={() => onOpenKeyChange(row.key)}
                  />
                ))}
              </RowList>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
