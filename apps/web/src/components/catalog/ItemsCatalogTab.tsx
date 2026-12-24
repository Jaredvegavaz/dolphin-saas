"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { UtensilsCrossed } from "lucide-react";
import { EmptyState, toast } from "@dolphin/ui";
import { toggleMenuItemActiveAction } from "@/actions/catalog-items";
import { unsnoozeMenuItemAction } from "@/actions/catalog-snooze";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { esMxMessages } from "@/lib/i18n";
import { groupByCategory } from "./catalog-utils";
import { MenuItemCard } from "./MenuItemCard";
import { SnoozeItemDialog } from "./SnoozeItemDialog";
import type { CatalogCategoryDto, CatalogMenuItemDto, CatalogWorkspaceData } from "./types";

const ALL = "all";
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
  const { items, categories, kitchens, activeLocation, canManageCatalog, canToggleSnooze } = data;
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(ALL);
  const [status, setStatus] = useState<StatusFilter>(ALL);
  const [type, setType] = useState<TypeFilter>(ALL);
  const [query, setQuery] = useState("");
  const [snoozeTarget, setSnoozeTarget] = useState<CatalogMenuItemDto | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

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

  async function runOnItem(
    item: CatalogMenuItemDto,
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string,
  ) {
    setBusyItemId(item.id);
    try {
      const res = await action();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(success);
      router.refresh();
    } catch {
      toast.error("No pudimos cambiar el platillo");
    } finally {
      setBusyItemId(null);
    }
  }

  const count = (value: StatusFilter) => items.filter((item) => matchesStatus(item, value)).length;

  return (
    <div className="flex flex-col gap-4">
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
              { value: "inactive", label: "Inactivos", count: count("inactive") },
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
              {section.name}{" "}
              <span className="tabular-nums text-sm font-normal text-[var(--ink-secondary)]">
                {section.items.length}
              </span>
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {section.items.map((item) => (
                <li key={item.id}>
                  <MenuItemCard
                    item={item}
                    kitchenName={kitchenNameOf(item)}
                    timezone={activeLocation.timezone}
                    busy={busyItemId === item.id}
                    canManageCatalog={canManageCatalog}
                    canToggleSnooze={canToggleSnooze}
                    onEdit={() => onEdit(item.id)}
                    onSnooze={() => setSnoozeTarget(item)}
                    onUnsnooze={() =>
                      runOnItem(
                        item,
                        () => unsnoozeMenuItemAction({ menuItemId: item.id }),
                        `Ya hay ${item.name} en ${activeLocation.name}`,
                      )
                    }
                    onActivate={() =>
                      runOnItem(
                        item,
                        () => toggleMenuItemActiveAction({ menuItemId: item.id, isActive: true }),
                        `"${item.name}" activado`,
                      )
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {canToggleSnooze ? (
        <SnoozeItemDialog
          item={snoozeTarget}
          locationName={activeLocation.name}
          onClose={() => setSnoozeTarget(null)}
        />
      ) : null}
    </div>
  );
}
