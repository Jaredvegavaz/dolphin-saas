"use client";

import { useState } from "react";
import { Percent, Plus } from "lucide-react";
import { GlassPanel, PillBar, type PillBarItem } from "@dolphin/ui";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { CategoriesTab } from "./CategoriesTab";
import { CategoryDialog } from "./CategoryDialog";
import { ItemsCatalogTab } from "./ItemsCatalogTab";
import { MenuItemSheet } from "./MenuItemSheet";
import { ModifierGroupDialog } from "./ModifierGroupDialog";
import { ModifiersTab } from "./ModifiersTab";
import { PricelistDialog } from "./PricelistDialog";
import { TaxDialog } from "./TaxDialog";
import { TaxesAndPricelistsTab } from "./TaxesAndPricelistsTab";
import type { CatalogWorkspaceData } from "./types";

type MenuTab = "items" | "categories" | "modifiers" | "pricing";
type EditorKind = "item" | "category" | "modifier" | "pricelist" | "tax";

const TABS: PillBarItem[] = [
  { id: "items", label: "Platillos" },
  { id: "categories", label: esMxMessages.catalog.categories.title },
  { id: "modifiers", label: esMxMessages.catalog.modifiers.title },
  { id: "pricing", label: "Precios e impuestos" },
];

const PRIMARY: Record<MenuTab, { label: string; kind: EditorKind }> = {
  items: { label: esMxMessages.catalog.items.new, kind: "item" },
  categories: { label: esMxMessages.catalog.categories.new, kind: "category" },
  modifiers: { label: "Nuevo grupo", kind: "modifier" },
  pricing: { label: "Nueva lista", kind: "pricelist" },
};

export function CatalogWorkspaceClient({
  data,
  initialTab = "items",
}: {
  data: CatalogWorkspaceData;
  initialTab?: MenuTab;
}) {
  const { canManageCatalog, canToggleSnooze } = data;
  const [tab, setTab] = useState<MenuTab>(initialTab);
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<{ kind: EditorKind; id: string | null }>({
    kind: "item",
    id: null,
  });

  function openEditor(kind: EditorKind, id: string | null = null) {
    setEditor({ kind, id });
    setOpen(true);
  }

  const editorProps = (kind: EditorKind) => ({
    open: open && editor.kind === kind,
    onOpenChange: setOpen,
  });
  const byId = <T extends { id: string }>(kind: EditorKind, rows: T[]): T | null =>
    editor.kind === kind ? (rows.find((row) => row.id === editor.id) ?? null) : null;

  const primary = PRIMARY[tab];

  return (
    <>
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
        <ScreenHeader
          title={esMxMessages.catalog.title}
          primary={
            canManageCatalog
              ? {
                  label: primary.label,
                  icon: <Plus className="h-4 w-4" aria-hidden="true" />,
                  onSelect: () => openEditor(primary.kind),
                }
              : null
          }
          actions={
            canManageCatalog && tab === "pricing"
              ? [
                  {
                    id: "tax",
                    label: esMxMessages.catalog.taxes.new,
                    icon: <Percent className="h-4 w-4" aria-hidden="true" />,
                    onSelect: () => openEditor("tax"),
                  },
                ]
              : []
          }
        />

        <PillBar
          items={TABS}
          value={tab}
          onValueChange={(id) => setTab(id as MenuTab)}
          ariaLabel="Secciones de Menú"
          className="max-w-full self-start"
        />

        {!canManageCatalog ? (
          <p className="text-sm text-[var(--ink-secondary)]">
            {canToggleSnooze
              ? "Puedes marcar qué se agotó. Los platillos y los precios los cambia un gerente."
              : "Solo puedes consultar. Los platillos y los precios los cambia un gerente."}
          </p>
        ) : null}

        {tab === "items" ? (
          <ItemsCatalogTab data={data} onEdit={(id) => openEditor("item", id)} />
        ) : null}
        {tab === "categories" ? (
          <CategoriesTab
            kitchens={data.kitchens}
            categories={data.categories}
            courseTemplates={data.courseTemplates}
            canManageCatalog={canManageCatalog}
            onEdit={(id) => openEditor("category", id)}
          />
        ) : null}
        {tab === "modifiers" ? (
          <ModifiersTab
            modifierGroups={data.modifierGroups}
            canManageCatalog={canManageCatalog}
            onEdit={(id) => openEditor("modifier", id)}
          />
        ) : null}
        {tab === "pricing" ? (
          <TaxesAndPricelistsTab
            data={data}
            onEditTax={(id) => openEditor("tax", id)}
            onEditPricelist={(id) => openEditor("pricelist", id)}
          />
        ) : null}
      </GlassPanel>

      {canManageCatalog ? (
        <>
          <MenuItemSheet
            {...editorProps("item")}
            item={byId("item", data.items)}
            categories={data.categories}
            taxes={data.taxes}
            modifierGroups={data.modifierGroups}
            comboChoices={data.items.filter((it) => it.itemType !== "COMBO" && it.isActive)}
            kitchens={data.kitchens}
          />
          <CategoryDialog
            {...editorProps("category")}
            category={byId("category", data.categories)}
            categories={data.categories}
            courseTemplates={data.courseTemplates}
            kitchens={data.kitchens}
          />
          <ModifierGroupDialog
            {...editorProps("modifier")}
            group={byId("modifier", data.modifierGroups)}
          />
          <PricelistDialog
            {...editorProps("pricelist")}
            pricelist={byId("pricelist", data.pricelists)}
            locations={data.locations}
            defaultTimezone={data.activeLocation.timezone}
            categories={data.categories}
            items={data.items}
          />
          <TaxDialog {...editorProps("tax")} tax={byId("tax", data.taxes)} />
        </>
      ) : null}
    </>
  );
}
