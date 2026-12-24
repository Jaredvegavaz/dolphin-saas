"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Pencil, Plus, Search, UtensilsCrossed, X } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Badge,
  Button,
  DishCard,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  type PillBarItem,
  toast,
} from "@dolphin/ui";
import { toggleMenuItemActiveAction } from "@/actions/catalog-items";
import { unsnoozeMenuItemAction } from "@/actions/catalog-snooze";
import { esMxMessages } from "@/lib/i18n";
import { formatSnoozeRemaining } from "./catalog-utils";
import { MenuItemSheet } from "./MenuItemSheet";
import { SnoozeItemDialog } from "./SnoozeItemDialog";
import type {
  CatalogCategoryDto,
  CatalogKitchenDto,
  CatalogMenuItemDto,
  CatalogModifierGroupDto,
  CatalogTaxDto,
} from "./types";

type StatusFilter = "all" | "available" | "snoozed" | "inactive";

export function ItemsCatalogTab({
  items,
  categories,
  kitchens,
  taxes,
  modifierGroups,
  activeLocationName,
  activeLocationTimezone,
  canManageCatalog,
  canToggleSnooze,
}: {
  items: CatalogMenuItemDto[];
  categories: CatalogCategoryDto[];
  kitchens: CatalogKitchenDto[];
  taxes: CatalogTaxDto[];
  modifierGroups: CatalogModifierGroupDto[];
  activeLocationName: string;
  activeLocationTimezone: string;
  canManageCatalog: boolean;
  canToggleSnooze: boolean;
}) {
  const router = useRouter();
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogMenuItemDto | null>(null);
  const [snoozeTarget, setSnoozeTarget] = useState<CatalogMenuItemDto | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const categoryPills = useMemo<PillBarItem[]>(() => {
    const comboCount = items.filter((it) => it.itemType === "COMBO").length;
    return [
      { id: "all", label: esMxMessages.common.all, count: items.length },
      { id: "__combos__", label: "Combos", count: comboCount },
      ...categories.map((cat) => ({
        id: cat.id,
        label: cat.name,
        count: items.filter((it) => it.categoryId === cat.id).length,
      })),
    ];
  }, [categories, items]);

  const filteredItems = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter === "__combos__" && item.itemType !== "COMBO") return false;
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "__combos__" &&
        item.categoryId !== categoryFilter
      ) {
        return false;
      }

      if (statusFilter === "available" && (!item.isActive || item.activeSnooze !== null)) {
        return false;
      }
      if (statusFilter === "snoozed" && item.activeSnooze === null) return false;
      if (statusFilter === "inactive" && item.isActive) return false;

      if (needle.length > 0) {
        const catName = item.categoryId ? categoryNameMap.get(item.categoryId) ?? "" : "";
        const haystack = [item.name, item.sku ?? "", item.description ?? "", catName]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [categoryFilter, categoryNameMap, items, searchQuery, statusFilter]);

  const comboChoices = useMemo(
    () => items.filter((it) => it.itemType !== "COMBO" && it.isActive),
    [items],
  );

  function openCreate() {
    setEditingItem(null);
    setSheetOpen(true);
  }

  function openEdit(item: CatalogMenuItemDto) {
    setEditingItem(item);
    setSheetOpen(true);
  }

  async function handleUnsnooze(item: CatalogMenuItemDto) {
    setBusyItemId(item.id);
    try {
      const res = await unsnoozeMenuItemAction({ menuItemId: item.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`"${item.name}" rehabilitado en ${activeLocationName}`);
      router.refresh();
    } catch {
      toast.error("No pudimos rehabilitar el platillo");
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleToggleActive(item: CatalogMenuItemDto) {
    setBusyItemId(item.id);
    try {
      const res = await toggleMenuItemActiveAction({
        menuItemId: item.id,
        isActive: !item.isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.isActive
          ? `"${item.name}" activado`
          : `"${item.name}" desactivado`,
      );
      router.refresh();
    } catch {
      toast.error("No pudimos cambiar el estado del platillo");
    } finally {
      setBusyItemId(null);
    }
  }

  const snoozedCount = items.filter((i) => i.activeSnooze !== null).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar platillo, combo o código..."
            aria-label="Buscar platillo, combo o código"
            className="pl-10 pr-10"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Limpiar búsqueda"
              className="spatial-focus-ring absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[var(--radius-pill)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "available", label: "Disponibles" },
              { id: "snoozed", label: `Agotados (${snoozedCount})` },
              { id: "inactive", label: "Inactivos" },
            ] as const
          ).map((f) => (
            <Button
              key={f.id}
              type="button"
              size="sm"
              variant={statusFilter === f.id ? "brand" : "glass"}
              onClick={() => setStatusFilter(f.id)}
            >
              {f.label}
            </Button>
          ))}

          {canManageCatalog ? (
            <Button type="button" variant="primary" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.catalog.items.new}</span>
            </Button>
          ) : null}
        </div>
      </div>

      <PillBar
        items={categoryPills}
        value={categoryFilter}
        onValueChange={setCategoryFilter}
        ariaLabel="Filtrar platillos por categoría"
      />

      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-6 w-6" aria-hidden="true" />}
          title={
            items.length === 0
              ? esMxMessages.emptyStates.menuItems.title
              : esMxMessages.emptyStates.searchResults.title
          }
          description={
            items.length === 0
              ? esMxMessages.emptyStates.menuItems.description
              : esMxMessages.emptyStates.searchResults.description
          }
          action={
            canManageCatalog && items.length === 0 ? (
              <Button type="button" variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.catalog.items.new}</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredItems.map((item) => {
            const catName = item.categoryId
              ? categoryNameMap.get(item.categoryId) ?? "Sin categoría"
              : "Sin categoría";
            const badgeText =
              item.itemType === "COMBO"
                ? `Combo · ${item.comboGroups.length} gpos`
                : item.variants.length > 0
                  ? `${item.variants.length} var.`
                  : !item.isActive
                    ? esMxMessages.common.inactive
                    : undefined;
            const isSnoozed = item.activeSnooze !== null;
            const isBusy = busyItemId === item.id;

            return (
              <div key={item.id} className="flex flex-col gap-2">
                <DishCard
                  title={item.name}
                  price={formatCentsToMxn(item.basePriceCents)}
                  subtitle={`${catName} · ${item.prepTimeMinutes} min`}
                  imageUrl={item.imageUrl}
                  allergens={item.allergenTags}
                  hasAllergens={item.hasMedicalAllergyWarning}
                  snoozed={isSnoozed}
                  snoozedLabel={esMxMessages.catalog.snooze.badge}
                  badge={badgeText}
                  disabled={!item.isActive}
                  addLabel={`Editar ${item.name}`}
                  onSelect={canManageCatalog ? () => openEdit(item) : undefined}
                  onAdd={canManageCatalog ? () => openEdit(item) : undefined}
                />

                <GlassPanel
                  plane={1}
                  radius="control"
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  {isSnoozed && item.activeSnooze ? (
                    <Badge variant="danger" size="sm" dot>
                      {formatSnoozeRemaining(
                        item.activeSnooze.endsAt,
                        activeLocationTimezone,
                      )}
                    </Badge>
                  ) : !item.isActive ? (
                    <Badge variant="neutral" size="sm" dot>
                      {esMxMessages.common.inactive}
                    </Badge>
                  ) : (
                    <Badge variant="available" size="sm" dot>
                      {esMxMessages.catalog.snooze.available}
                    </Badge>
                  )}

                  <div className="flex items-center gap-1.5">
                    {canToggleSnooze ? (
                      isSnoozed ? (
                        <Button
                          type="button"
                          variant="glass"
                          size="sm"
                          shape="control"
                          loading={isBusy}
                          onClick={() => handleUnsnooze(item)}
                        >
                          <CheckCircle2 className="h-4 w-4 text-[var(--status-available)]" aria-hidden="true" />
                          <span>Rehabilitar</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          shape="control"
                          disabled={isBusy || !item.isActive}
                          onClick={() => setSnoozeTarget(item)}
                        >
                          <Ban className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
                          <span>Agotar</span>
                        </Button>
                      )
                    ) : null}

                    {canManageCatalog ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          shape="control"
                          disabled={isBusy}
                          onClick={() => openEdit(item)}
                          aria-label={`Editar ${item.name}`}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        {!item.isActive ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            shape="control"
                            loading={isBusy}
                            onClick={() => handleToggleActive(item)}
                          >
                            Activar
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </GlassPanel>
              </div>
            );
          })}
        </div>
      )}

      {canManageCatalog ? (
        <MenuItemSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          item={editingItem}
          categories={categories}
          taxes={taxes}
          modifierGroups={modifierGroups}
          comboChoices={comboChoices}
          kitchens={kitchens}
        />
      ) : null}

      {canToggleSnooze ? (
        <SnoozeItemDialog
          item={snoozeTarget}
          locationName={activeLocationName}
          onClose={() => setSnoozeTarget(null)}
        />
      ) : null}
    </div>
  );
}
