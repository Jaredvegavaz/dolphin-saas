"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, FolderTree, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  cn,
  EmptyState,
  GlassPanel,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { ensureDefaultCourseTemplatesAction } from "@/actions/catalog-categories";
import { esMxMessages } from "@/lib/i18n";
import { CATEGORY_COLOR_DOT_CLASSES, formatHourNumber } from "./catalog-utils";
import { CategoryDialog, DeleteCategoryDialog } from "./CategoryDialog";
import type { CatalogCategoryDto, CatalogCourseTemplateDto, CatalogKitchenDto } from "./types";

export function CategoriesTab({
  categories,
  kitchens,
  courseTemplates,
  canManageCatalog,
}: {
  categories: CatalogCategoryDto[];
  kitchens: CatalogKitchenDto[];
  courseTemplates: CatalogCourseTemplateDto[];
  canManageCatalog: boolean;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CatalogCategoryDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CatalogCategoryDto | null>(null);
  const [seedingCourses, setSeedingCourses] = useState(false);

  const courseNameMap = useMemo(
    () => new Map(courseTemplates.map((ct) => [ct.id, ct.name])),
    [courseTemplates],
  );
  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  async function handleSeedCourses() {
    setSeedingCourses(true);
    try {
      const res = await ensureDefaultCourseTemplatesAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.createdCount > 0
          ? "Tiempos de servicio creados (Entradas, Platos Fuertes, Postres)"
          : "Los tiempos base ya están configurados",
      );
      router.refresh();
    } catch {
      toast.error("No pudimos crear los tiempos base");
    } finally {
      setSeedingCourses(false);
    }
  }

  function openCreate() {
    setEditingCategory(null);
    setDialogOpen(true);
  }

  function openEdit(cat: CatalogCategoryDto) {
    setEditingCategory(cat);
    setDialogOpen(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-[var(--ink-secondary)]">
            Tiempos de servicio:
          </span>
          {courseTemplates.length === 0 ? (
            <span className="text-xs text-[var(--ink-muted)]">Sin tiempos creados</span>
          ) : (
            courseTemplates.map((ct) => (
              <Badge key={ct.id} variant="occupied" size="sm">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{ct.name}</span>
              </Badge>
            ))
          )}
          {canManageCatalog && courseTemplates.length === 0 ? (
            <Button
              type="button"
              variant="glass"
              size="sm"
              shape="control"
              loading={seedingCourses}
              onClick={handleSeedCourses}
            >
              Crear tiempos base
            </Button>
          ) : null}
        </div>

        {canManageCatalog ? (
          <Button type="button" variant="primary" size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.catalog.categories.new}</span>
          </Button>
        ) : null}
      </div>

      {categories.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="h-6 w-6" aria-hidden="true" />}
          title={esMxMessages.catalog.categories.empty}
          description="Organiza tus platillos por categorías, horarios del día y tiempos de cocina."
          action={
            canManageCatalog ? (
              <Button type="button" variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.catalog.categories.new}</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {categories.map((cat) => {
            const courseName = cat.defaultCourseTemplateId
              ? courseNameMap.get(cat.defaultCourseTemplateId)
              : undefined;
            const parentName = cat.parentId ? categoryNameMap.get(cat.parentId) : undefined;
            const dotClass =
              CATEGORY_COLOR_DOT_CLASSES[cat.colorToken ?? "teal"] ??
              "bg-[var(--accent-secondary)]";

            return (
              <GlassPanel
                key={cat.id}
                plane={1}
                radius="card"
                className="flex flex-col justify-between gap-3 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn("mt-1.5 h-3 w-3 shrink-0 rounded-[var(--radius-pill)]", dotClass)}
                    />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate text-base font-semibold text-[var(--ink-primary)]">
                        {cat.name}
                      </span>
                      {cat.description ? (
                        <p className="line-clamp-1 text-xs text-[var(--ink-secondary)]">
                          {cat.description}
                        </p>
                      ) : null}
                      {parentName ? (
                        <span className="text-xs text-[var(--ink-muted)]">
                          Subcategoría de {parentName}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <StatusPill variant={cat.isActive ? "available" : "neutral"}>
                    {cat.isActive ? esMxMessages.common.active : esMxMessages.common.inactive}
                  </StatusPill>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral" size="sm">
                      Orden {cat.sequence}
                    </Badge>
                    <Badge variant="neutral" size="sm">
                      {esMxMessages.catalog.categories.itemCount.replace(
                        "{count}",
                        String(cat.itemCount),
                      )}
                    </Badge>
                    <Badge variant="neutral" size="sm">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {formatHourNumber(cat.availableFromHour)}–
                        {formatHourNumber(cat.availableUntilHour)}
                      </span>
                    </Badge>
                    {courseName ? (
                      <Badge variant="occupied" size="sm">
                        {courseName}
                      </Badge>
                    ) : null}
                  </div>

                  {canManageCatalog ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        shape="control"
                        onClick={() => openEdit(cat)}
                        aria-label={`Editar ${cat.name}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        shape="control"
                        onClick={() => setDeleteTarget(cat)}
                        aria-label={`Eliminar ${cat.name}`}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}

      {canManageCatalog ? (
        <>
          <CategoryDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            category={editingCategory}
            categories={categories}
            courseTemplates={courseTemplates}
            kitchens={kitchens}
          />
          <DeleteCategoryDialog
            category={deleteTarget}
            onClose={() => setDeleteTarget(null)}
          />
        </>
      ) : null}
    </div>
  );
}
