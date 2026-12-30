"use client";

import { useState } from "react";
import { ChefHat, Plus } from "lucide-react";
import { Button, EmptyState, GlassPanel } from "@dolphin/ui";
import { RowButton, RowList } from "@/components/screen/RowList";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { KitchenDialog } from "./KitchenDialog";
import { KitchenScreensSwitch } from "./KitchenScreensSwitch";
import { ReadyAlertsSetting } from "./ReadyAlertsSetting";
import type {
  KitchenCategoryOption,
  KitchenPrinterOption,
  KitchenStationItem,
  ReadyAlertsSummary,
} from "./types";

const GRID = "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_5rem_1rem]";

function describeDishes(station: KitchenStationItem, categoryNames: ReadonlyMap<string, string>) {
  const parts = station.categoryIds.flatMap((id) => categoryNames.get(id) ?? []);
  if (station.dishNames.length === 1) parts.push("1 platillo más");
  if (station.dishNames.length > 1) parts.push(`${station.dishNames.length} platillos más`);
  return parts.length > 0 ? parts.join(", ") : "Sin categorías";
}

function describeOutput({ usesScreen, printerName }: KitchenStationItem): string {
  if (!printerName) return "En pantalla";
  return usesScreen ? "En pantalla y en papel" : "En papel";
}

export function KitchensClient({
  stations,
  categories,
  printers,
  readyAlerts,
}: {
  stations: KitchenStationItem[];
  categories: KitchenCategoryOption[];
  printers: KitchenPrinterOption[];
  readyAlerts: ReadyAlertsSummary;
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
        backHref="/app/configuracion"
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

      {active.length > 0 ? <KitchenScreensSwitch stations={active} /> : null}

      {unassigned.length > 0 ? (
        <p
          role="status"
          className="rounded-[var(--radius-control)] border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]"
        >
          Sin cocina: {unassigned.map((category) => category.name).join(", ")}. Sus platillos
          llegan a todas las pantallas o a la primera impresora.
        </p>
      ) : null}

      {stations.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="h-7 w-7" aria-hidden="true" />}
          title="Divide tu cocina"
          description="Crea una por cada área, como cocina fría, cocina caliente o barra. Cada una recibe sus pedidos en pantalla, en papel o en ambas."
          action={
            <Button type="button" variant="primary" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nueva cocina</span>
            </Button>
          }
        />
      ) : (
        <RowList label="Cocinas">
          {stations.map((station) => (
            <RowButton
              key={station.id}
              gridClassName={GRID}
              title={station.name}
              subtitle={
                active.length === 1 && active[0] === station
                  ? "Todos los platillos"
                  : describeDishes(station, categoryNames)
              }
              onOpen={() => setEditing(station)}
            >
              <span className="text-xs text-[var(--ink-secondary)] md:text-sm">
                {describeOutput(station)}
              </span>
              <span className="text-xs text-[var(--ink-muted)] md:text-sm">
                {station.isActive ? "" : "Apagada"}
              </span>
            </RowButton>
          ))}
        </RowList>
      )}

      {/* Without a screen nobody tells Dolphin that the food is ready. */}
      {active.some((station) => station.usesScreen) ? <ReadyAlertsSetting {...readyAlerts} /> : null}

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
