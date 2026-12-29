"use client";

import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { cn, DishTile, EmptyState, Input, PillBar } from "@dolphin/ui";
import {
  formatMenuPrice,
  type PosCatalogItemDto,
  type PosOrderDetailDto,
  type PosWorkspaceBootstrap,
} from "./types";

const ALL = "ALL";

function describeChoices(item: PosCatalogItemDto): string | undefined {
  if (item.itemType === "COMBO") return "Combo";
  if (item.variants.length > 0) return `${item.variants.length} tamaños`;
  if (item.modifierGroups.length > 0) return "Con opciones";
  return undefined;
}

function countPiecesByItem(order: PosOrderDetailDto | null): ReadonlyMap<string, number> {
  const pieces = new Map<string, number>();
  for (const line of order?.lines ?? []) {
    if (line.comboParentLineId) continue;
    pieces.set(line.menuItemId, (pieces.get(line.menuItemId) ?? 0) + line.qty);
  }
  return pieces;
}

/** Categories, search and dishes; touching a dish adds it to the open account. */
export function PosMenuBrowser({
  bootstrap,
  order,
  addingItemId,
  accounts,
  onSelect,
}: {
  bootstrap: PosWorkspaceBootstrap;
  order: PosOrderDetailDto | null;
  addingItemId: string | null;
  /** Buttons to change to another account, next to the search. */
  accounts: ReactNode;
  onSelect: (item: PosCatalogItemDto) => void;
}) {
  const [categoryId, setCategoryId] = useState(ALL);
  const [query, setQuery] = useState("");
  const pieces = countPiecesByItem(order);
  const q = query.trim().toLowerCase();

  // Searching looks in the whole menu: nobody remembers the category while typing a name.
  const visible = bootstrap.items.filter((item) =>
    q
      ? [item.name, item.sku, item.barcode].some((text) => text?.toLowerCase().includes(q))
      : categoryId === ALL || item.categoryId === categoryId,
  );
  const categories = [
    { id: ALL, label: "Todo" },
    // An empty category is a dead end in the middle of a sale.
    ...bootstrap.categories
      .filter((category) => bootstrap.items.some((item) => item.categoryId === category.id))
      .map((category) => ({ id: category.id, label: category.name })),
  ];

  function chooseCategory(id: string) {
    setCategoryId(id);
    setQuery("");
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 lg:min-h-0 lg:flex-row lg:gap-0">
      <div
        role="group"
        aria-label="Categorías del menú"
        className="hidden w-48 shrink-0 flex-col gap-0.5 overflow-y-auto px-3 py-4 lg:flex xl:w-52"
      >
        {categories.map((category) => {
          const selected = !q && category.id === categoryId;
          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={selected}
              onClick={() => chooseCategory(category.id)}
              className={cn(
                "spatial-focus-ring flex min-h-12 shrink-0 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] px-3.5 text-left text-sm",
                selected
                  ? "bg-[var(--accent-secondary-soft)] font-semibold text-[var(--accent-primary)]"
                  : "spatial-hover-surface font-medium text-[var(--ink-primary)]",
              )}
            >
              <span className="min-w-0 break-words">{category.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0 lg:pt-4">
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:mr-4 lg:ml-1">
          <div className="relative min-w-36 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar platillo"
              aria-label="Buscar platillo o clave"
              className="min-h-12 pl-11"
            />
          </div>
          {accounts}
        </div>
        <PillBar
          ariaLabel="Categorías del menú"
          className="lg:hidden"
          value={q ? "" : categoryId}
          onValueChange={chooseCategory}
          items={categories}
        />

        {visible.length === 0 ? (
          <EmptyState
            title={q ? "Ningún platillo se llama así" : "Esta categoría no tiene platillos"}
            description={
              q ? "Revisa cómo lo escribiste o busca por categoría." : "Elige otra categoría."
            }
          />
        ) : (
          <div
            className="grid grid-cols-2 gap-3 p-0.5 sm:grid-cols-3 lg:min-h-0 lg:auto-rows-max lg:overflow-y-auto lg:pr-4 lg:pb-4 lg:pl-1 xl:grid-cols-4 2xl:grid-cols-5"
          >
            {visible.map((item) => (
              <DishTile
                key={item.id}
                name={item.name}
                price={formatMenuPrice(item.basePriceCents)}
                quantity={pieces.get(item.id) ?? 0}
                note={describeChoices(item)}
                // Only matters when someone at the table is allergic; a warning on every dish is noise.
                allergens={order?.hasAllergy ? item.allergenTags : undefined}
                soldOut={item.snoozed}
                soldOutLabel={item.snoozeReason ? `Agotado: ${item.snoozeReason}` : "Agotado"}
                disabled={addingItemId === item.id}
                onSelect={() => onSelect(item)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
