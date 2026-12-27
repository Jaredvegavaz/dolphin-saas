"use client";

import { useState } from "react";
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
  flush,
  onSelect,
}: {
  bootstrap: PosWorkspaceBootstrap;
  order: PosOrderDetailDto | null;
  addingItemId: string | null;
  /** Full screen: the columns touch the edges and scroll on their own. */
  flush: boolean;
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
    { id: ALL, label: "Todo", count: bootstrap.items.length },
    ...bootstrap.categories.map((category) => ({
      id: category.id,
      label: category.name,
      count: bootstrap.items.filter((item) => item.categoryId === category.id).length,
    })),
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
        className={cn(
          "hidden w-48 shrink-0 flex-col gap-0.5 overflow-y-auto lg:flex xl:w-52",
          flush ? "px-3 py-4" : "pr-4",
        )}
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
              <span className="text-sm font-normal tabular-nums text-[var(--ink-muted)]">
                {category.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className={cn("flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0", flush && "lg:pt-4")}>
        <div className={cn("relative shrink-0", flush && "lg:mr-4 lg:ml-1")}>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar platillo o clave"
            aria-label="Buscar platillo o clave"
            className="min-h-12 pl-11"
          />
        </div>
        <PillBar
          ariaLabel="Categorías del menú"
          className="lg:hidden"
          value={q ? "" : categoryId}
          onValueChange={chooseCategory}
          items={categories.map(({ id, label }) => ({ id, label }))}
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
            className={cn(
              "grid grid-cols-2 gap-3 p-0.5 sm:grid-cols-3 lg:min-h-0 lg:auto-rows-max lg:grid-cols-2 lg:overflow-y-auto 2xl:grid-cols-3",
              flush && "lg:grid-cols-3 lg:pr-4 lg:pb-4 lg:pl-1 xl:grid-cols-4 2xl:grid-cols-5",
            )}
          >
            {visible.map((item) => (
              <DishTile
                key={item.id}
                name={item.name}
                price={formatMenuPrice(item.basePriceCents)}
                quantity={pieces.get(item.id) ?? 0}
                note={describeChoices(item)}
                allergens={item.allergenTags}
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
