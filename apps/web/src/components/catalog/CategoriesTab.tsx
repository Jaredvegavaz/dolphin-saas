"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderTree } from "lucide-react";
import { Badge, Button, EmptyState, toast } from "@dolphin/ui";
import { ensureDefaultCourseTemplatesAction } from "@/actions/catalog-categories";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import { formatServiceHours } from "./catalog-utils";
import type { CatalogCategoryDto, CatalogCourseTemplateDto, CatalogKitchenDto } from "./types";

export function CategoriesTab({
  categories,
  kitchens,
  courseTemplates,
  onEdit,
}: {
  categories: CatalogCategoryDto[];
  kitchens: CatalogKitchenDto[];
  courseTemplates: CatalogCourseTemplateDto[];
  onEdit: (categoryId: string) => void;
}) {
  const router = useRouter();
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
      {categories.length > 0 && courseTemplates.length === 0 ? (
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
        <RowList label={esMxMessages.catalog.categories.title}>
          {categories.map((category) => {
            const parentName = nameOf(category.parentId);
            const details = [
              `${category.itemCount} ${category.itemCount === 1 ? "platillo" : "platillos"}`,
              kitchens.length > 1 ? nameOf(category.kitchenStationId) : null,
              formatServiceHours(category),
              parentName ? `Dentro de ${parentName}` : null,
            ].filter(Boolean);
            return (
              <RowButton
                key={category.id}
                gridClassName="md:grid-cols-[minmax(0,1fr)_auto_1rem]"
                title={category.name}
                subtitle={<span className="tabular-nums">{details.join(" · ")}</span>}
                onOpen={() => onEdit(category.id)}
              >
                {category.isActive ? (
                  <span />
                ) : (
                  <Badge variant="neutral" size="sm" dot>
                    Inactiva
                  </Badge>
                )}
              </RowButton>
            );
          })}
        </RowList>
      )}
    </div>
  );
}
