"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderTree, Pencil, Trash2 } from "lucide-react";
import { Badge, Button, cn, EmptyState, GlassPanel, toast } from "@dolphin/ui";
import { ensureDefaultCourseTemplatesAction } from "@/actions/catalog-categories";
import { esMxMessages } from "@/lib/i18n";
import { CATEGORY_COLOR_DOT_CLASSES, formatServiceHours } from "./catalog-utils";
import { DeleteCategoryDialog } from "./CategoryDialog";
import type { CatalogCategoryDto, CatalogCourseTemplateDto, CatalogKitchenDto } from "./types";

export function CategoriesTab({
  categories,
  kitchens,
  courseTemplates,
  canManageCatalog,
  onEdit,
}: {
  categories: CatalogCategoryDto[];
  kitchens: CatalogKitchenDto[];
  courseTemplates: CatalogCourseTemplateDto[];
  canManageCatalog: boolean;
  onEdit: (categoryId: string) => void;
}) {
  const router = useRouter();
  const [deleteTarget, setDeleteTarget] = useState<CatalogCategoryDto | null>(null);
  const [seedingCourses, setSeedingCourses] = useState(false);

  const names = useMemo(
    () =>
      new Map(
        [...courseTemplates, ...categories, ...kitchens].map((row) => [row.id, row.name] as const),
      ),
    [categories, courseTemplates, kitchens],
  );
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? null) : null);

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
          ? "Tiempos de servicio creados: Entradas, Platos Fuertes y Postres"
          : "Los tiempos de servicio ya existen",
      );
      router.refresh();
    } catch {
      toast.error("No pudimos crear los tiempos de servicio");
    } finally {
      setSeedingCourses(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {canManageCatalog && courseTemplates.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--ink-secondary)]">
            Los tiempos de servicio separan entradas, platos fuertes y postres.
          </p>
          <Button
            type="button"
            variant="glass"
            size="sm"
            loading={seedingCourses}
            onClick={handleSeedCourses}
          >
            Crear tiempos de servicio
          </Button>
        </div>
      ) : null}

      {categories.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="h-6 w-6" aria-hidden="true" />}
          title={esMxMessages.catalog.categories.empty}
          description="Las categorías ordenan los platillos en Vender, en Meseros y en tu menú público."
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {categories.map((category) => {
            const parentName = nameOf(category.parentId);
            const details = [
              `${category.itemCount} ${category.itemCount === 1 ? "platillo" : "platillos"}`,
              kitchens.length > 1 ? nameOf(category.kitchenStationId) : null,
              nameOf(category.defaultCourseTemplateId),
              formatServiceHours(category),
              parentName ? `Dentro de ${parentName}` : null,
            ].filter(Boolean);

            return (
              <li key={category.id}>
                <GlassPanel
                  plane={1}
                  radius="card"
                  className="flex h-full items-center gap-3 py-3 pr-2 pl-4"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-3 w-3 shrink-0 rounded-[var(--radius-pill)]",
                      CATEGORY_COLOR_DOT_CLASSES[category.colorToken ?? "teal"] ??
                        "bg-[var(--accent-secondary)]",
                    )}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                        {category.name}
                      </h2>
                      {!category.isActive ? (
                        <Badge variant="neutral" size="sm" dot>
                          Inactiva
                        </Badge>
                      ) : null}
                    </div>
                    <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
                      {details.join(" · ")}
                    </p>
                  </div>

                  {canManageCatalog ? (
                    <div className="flex shrink-0 items-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        shape="control"
                        onClick={() => onEdit(category.id)}
                        aria-label={`Editar ${category.name}`}
                      >
                        <Pencil className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        shape="control"
                        onClick={() => setDeleteTarget(category)}
                        aria-label={`Eliminar ${category.name}`}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}
                </GlassPanel>
              </li>
            );
          })}
        </ul>
      )}

      {canManageCatalog ? (
        <DeleteCategoryDialog category={deleteTarget} onClose={() => setDeleteTarget(null)} />
      ) : null}
    </div>
  );
}
