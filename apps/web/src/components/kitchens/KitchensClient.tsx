"use client";

import { useState } from "react";
import { ChefHat, Plus } from "lucide-react";
import { Badge, Button, EmptyState, GlassPanel } from "@dolphin/ui";
import { RowButton, RowList } from "@/components/screen/RowList";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { KitchenDialog } from "./KitchenDialog";
import type { KitchenCategoryOption, KitchenPrinterOption, KitchenStationItem } from "./types";

const GRID = "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_7rem_1rem]";

function describeDishes(station: KitchenStationItem, categoryNames: ReadonlyMap<string, string>) {
  const parts = station.categoryIds.flatMap((id) => categoryNames.get(id) ?? []);
  if (station.dishNames.length === 1) parts.push("1 platillo más");
  if (station.dishNames.length > 1) parts.push(`${station.dishNames.length} platillos más`);
  return parts.length > 0 ? parts.join(", ") : "Sin categorías";
}

export function KitchensClient({
  stations,
  categories,
  printers,
}: {
  stations: KitchenStationItem[];
  categories: KitchenCategoryOption[];
  printers: KitchenPrinterOption[];
}) {
  const [editing, setEditing] = useState<KitchenStationItem | "new" | null>(null);
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const active = stations.filter((station) => station.isActive);
  const assigned = new Set(active.flatMap((station) => station.categoryIds));
  // A single kitchen receives everything, so nothing can be missing.
  const unassigned =
    active.length > 1 ? categories.filter((category) => !assigned.has(category.id)) : [];

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader
        title={esMxMessages.navigation.kitchens}
        primary={
          stations.length > 0
            ? {
                label: "Nueva cocina",
                icon: <Plus className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => setEditing("new"),
              }
            : null
        }
      />

      {unassigned.length > 0 ? (
        <p
          role="status"
          className="rounded-[var(--radius-control)] border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]"
        >
          Sin cocina: {unassigned.map((category) => category.name).join(", ")}. Sus platillos
          aparecen en todas las cocinas.
        </p>
      ) : null}

      {stations.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="h-7 w-7" aria-hidden="true" />}
          title="Divide tu cocina"
          description="Crea una por cada área, como cocina fría, cocina caliente o barra. Cada una tendrá su propia pantalla."
          action={
            <Button type="button" variant="primary" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nueva cocina</span>
            </Button>
          }
        />
      ) : (
        <RowList
          label="Cocinas"
          gridClassName={GRID}
          columns={[{ label: "Cocina" }, { label: "Impresora" }, { label: "Estado" }]}
        >
          {stations.map((station) => (
            <RowButton
              key={station.id}
              gridClassName={GRID}
              title={station.name}
              subtitle={describeDishes(station, categoryNames)}
              onOpen={() => setEditing(station)}
            >
              <span className="text-xs text-[var(--ink-secondary)] md:text-sm">
                {station.printerName ?? "Solo pantalla"}
              </span>
              <span>
                <Badge variant={station.isActive ? "available" : "neutral"}>
                  {station.isActive ? "Activa" : "Inactiva"}
                </Badge>
              </span>
            </RowButton>
          ))}
        </RowList>
      )}

      <KitchenDialog
        station={editing}
        stations={stations}
        categories={categories}
        printers={printers}
        onClose={() => setEditing(null)}
      />
    </GlassPanel>
  );
}
