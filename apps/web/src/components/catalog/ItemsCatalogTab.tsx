"use client";

import { useMemo, useState } from "react";
import { UtensilsCrossed } from "lucide-react";
import { Badge, EmptyState } from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import { formatMenuPrice, groupByCategory } from "./catalog-utils";
import type { CatalogCategoryDto, CatalogMenuItemDto, CatalogWorkspaceData } from "./types";

const ALL = "all";
/** A shorter menu is read at a glance, without searching. */
const SEARCH_FROM_ITEMS = 8;
type StatusFilter = "all" | "available" | "snoozed" | "inactive";
type TypeFilter = "all" | "dish" | "combo";

function matchesStatus(item: CatalogMenuItemDto, status: StatusFilter): boolean {
  if (status === "available") return item.isActive && item.activeSnooze === null;
  if (status === "snoozed") return item.activeSnooze !== null;
  if (status === "inactive") return !item.isActive;
  return true;
}

export function ItemsCatalogTab({
  data,
  onEdit,
}: {
  data: CatalogWorkspaceData;
  onEdit: (itemId: string) => void;
}) {
  const { items, categories, kitchens } = data;
  const [categoryId, setCategoryId] = useState(ALL);
  const [status, setStatus] = useState<StatusFilter>(ALL);
  const [type, setType] = useState<TypeFilter>(ALL);
  const [query, setQuery] = useState("");

  const categoryById = useMemo(
    () => new Map<string, CatalogCategoryDto>(categories.map((c) => [c.id, c])),
    [categories],
  );
  const kitchenNames = useMemo(() => new Map(kitchens.map((k) => [k.id, k.name])), [kitchens]);

  const sections = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = items.filter((item) => {
      if (categoryId !== ALL && item.categoryId !== categoryId) return false;
      if (type !== ALL && (item.itemType === "COMBO") !== (type === "combo")) return false;
      if (!matchesStatus(item, status)) return false;
      if (!needle) return true;
      const categoryName = item.categoryId ? categoryById.get(item.categoryId)?.name : "";
      return [item.name, item.sku, item.barcode, item.description, categoryName]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    return groupByCategory(visible, categories);
  }, [categories, categoryById, categoryId, items, query, status, type]);

  function kitchenNameOf(item: CatalogMenuItemDto): string | null {
    if (kitchens.length < 2 || item.itemType === "COMBO") return null;
    const categoryKitchen = item.categoryId
      ? categoryById.get(item.categoryId)?.kitchenStationId
      : null;
    const stationId = item.kitchenStationId ?? categoryKitchen;
    return stationId ? (kitchenNames.get(stationId) ?? null) : null;
  }

  function describeItem(item: CatalogMenuItemDto): string {
    const sizes = item.variants.length;
    return [
      item.itemType === "COMBO" ? "Combo" : null,
      sizes > 0 ? `${sizes} ${sizes === 1 ? "tamaño" : "tamaños"}` : null,
      kitchenNameOf(item),
    ]
      .filter(Boolean)
      .join(" · ");
  }

  const count = (value: StatusFilter) => items.filter((item) => matchesStatus(item, value)).length;

  return (
    <div className="flex flex-col gap-4">
      {items.length >= SEARCH_FROM_ITEMS ? (
      <ListToolbar
        search={{ value: query, label: "Buscar platillo o código", onChange: setQuery }}
        filters={[
          {
            id: "status",
            label: "Estado",
            value: status,
            defaultValue: ALL,
            options: [
              { value: ALL, label: "Todos", count: items.length },
              { value: "available", label: "Disponibles", count: count("available") },
              { value: "snoozed", label: "Agotados", count: count("snoozed") },
              { value: "inactive", label: "Fuera del menú", count: count("inactive") },
            ],
            onChange: (value) => setStatus(value as StatusFilter),
          },
          {
            id: "category",
            label: "Categoría",
            value: categoryId,
            defaultValue: ALL,
            options: [
              { value: ALL, label: "Todas las categorías" },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ],
            onChange: setCategoryId,
          },
          {
            id: "type",
            label: "Tipo",
            value: type,
            defaultValue: ALL,
            options: [
              { value: ALL, label: "Platillos y combos" },
              { value: "dish", label: "Solo platillos" },
              { value: "combo", label: "Solo combos" },
            ],
            onChange: (value) => setType(value as TypeFilter),
          },
        ]}
      />
      ) : null}

      {sections.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-6 w-6" aria-hidden="true" />}
          title={
            items.length === 0
              ? esMxMessages.emptyStates.menuItems.title
              : "Ningún platillo coincide"
          }
          description={
            items.length === 0
              ? esMxMessages.emptyStates.menuItems.description
              : "Cambia la búsqueda o quita los filtros."
          }
        />
      ) : (
        sections.map((section) => (
          <section
            key={section.id}
            aria-labelledby={`menu-section-${section.id}`}
            className="flex flex-col gap-2.5"
          >
            <h2
              id={`menu-section-${section.id}`}
              className="text-base font-semibold text-[var(--ink-primary)]"
            >
              {section.name}
            </h2>
            <RowList label={section.name}>
              {section.items.map((item) => (
                <RowButton
                  key={item.id}
                  gridClassName="md:grid-cols-[minmax(0,1fr)_auto_7rem_1rem]"
                  title={item.name}
                  subtitle={describeItem(item)}
                  leading={
                    item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt=""
                        loading="lazy"
                        className="h-10 w-10 shrink-0 rounded-[var(--radius-control)] object-cover"
                      />
                    ) : null
                  }
                  onOpen={() => onEdit(item.id)}
                >
                  <ItemState item={item} />
                  <span className="tabular-nums text-right text-sm font-medium text-[var(--ink-primary)]">
                    {formatMenuPrice(item)}
                  </span>
                </RowButton>
              ))}
            </RowList>
          </section>
        ))
      )}
    </div>
  );
}

/** Nothing to say while the dish can be sold. */
function ItemState({ item }: { item: CatalogMenuItemDto }) {
  if (!item.isActive) {
    return (
      <Badge variant="neutral" size="sm" dot>
        Fuera del menú
      </Badge>
    );
  }
  return item.activeSnooze ? (
    <Badge variant="danger" size="sm" dot>
      Agotado
    </Badge>
  ) : (
    <span className="hidden md:block" />
  );
}
