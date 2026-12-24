"use client";

import { useMemo, useState } from "react";
import {
  FolderTree,
  Percent,
  ShieldAlert,
  SlidersHorizontal,
  UtensilsCrossed,
} from "lucide-react";
import {
  Badge,
  GlassPanel,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { CategoriesTab } from "./CategoriesTab";
import { ItemsCatalogTab } from "./ItemsCatalogTab";
import { ModifiersTab } from "./ModifiersTab";
import { TaxesAndPricelistsTab } from "./TaxesAndPricelistsTab";
import type { CatalogWorkspaceData } from "./types";

type CatalogTabKey = "items" | "categories" | "modifiers" | "pricing";

export function CatalogWorkspaceClient({ data }: { data: CatalogWorkspaceData }) {
  const [activeTab, setActiveTab] = useState<CatalogTabKey>("items");

  const stats = useMemo(() => {
    const activeItems = data.items.filter((i) => i.isActive).length;
    const combos = data.items.filter((i) => i.itemType === "COMBO").length;
    const snoozed = data.items.filter((i) => i.activeSnooze !== null).length;
    return { activeItems, combos, snoozed };
  }, [data.items]);

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.catalog.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Platillos, combos, categorías por horario, opciones, impuestos y agotados de{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                {data.activeLocation.name}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="available" size="md" dot>
              {stats.activeItems} activos
            </Badge>
            <Badge variant="occupied" size="md">
              {stats.combos} combos
            </Badge>
            <Badge variant={stats.snoozed > 0 ? "danger" : "neutral"} size="md" dot>
              {stats.snoozed} agotados
            </Badge>
          </div>
        </div>

        {!data.canManageCatalog ? (
          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center gap-3 p-3.5 text-sm text-[var(--ink-secondary)]"
          >
            <ShieldAlert
              className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <span>
              {data.canToggleSnooze
                ? "Puedes marcar o rehabilitar platillos agotados en esta sucursal. La edición de precios e impuestos requiere rol Gerente o superior."
                : "Vista de solo lectura. Solo gerentes o propietarios pueden modificar el catálogo."}
            </span>
          </GlassPanel>
        ) : null}

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as CatalogTabKey)}
          className="flex flex-col gap-2"
        >
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="items" className="gap-2">
              <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
              <span>Platillos y Combos</span>
            </TabsTrigger>
            <TabsTrigger value="categories" className="gap-2">
              <FolderTree className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.catalog.categories.title}</span>
            </TabsTrigger>
            <TabsTrigger value="modifiers" className="gap-2">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Opciones y extras</span>
            </TabsTrigger>
            <TabsTrigger value="pricing" className="gap-2">
              <Percent className="h-4 w-4" aria-hidden="true" />
              <span>Impuestos y Listas de Precios</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="items">
            <ItemsCatalogTab
              kitchens={data.kitchens}
              items={data.items}
              categories={data.categories}
              taxes={data.taxes}
              modifierGroups={data.modifierGroups}
              activeLocationName={data.activeLocation.name}
              activeLocationTimezone={data.activeLocation.timezone}
              canManageCatalog={data.canManageCatalog}
              canToggleSnooze={data.canToggleSnooze}
            />
          </TabsContent>

          <TabsContent value="categories">
            <CategoriesTab
              kitchens={data.kitchens}
              categories={data.categories}
              courseTemplates={data.courseTemplates}
              canManageCatalog={data.canManageCatalog}
            />
          </TabsContent>

          <TabsContent value="modifiers">
            <ModifiersTab
              modifierGroups={data.modifierGroups}
              canManageCatalog={data.canManageCatalog}
            />
          </TabsContent>

          <TabsContent value="pricing">
            <TaxesAndPricelistsTab
              taxes={data.taxes}
              pricelists={data.pricelists}
              locations={data.locations}
              activeLocation={data.activeLocation}
              categories={data.categories}
              items={data.items}
              canManageCatalog={data.canManageCatalog}
            />
          </TabsContent>
        </Tabs>
      </GlassPanel>
    </div>
  );
}
