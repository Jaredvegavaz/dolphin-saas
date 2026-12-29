"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, Layers, Percent, Plus } from "lucide-react";
import { GlassPanel, PillBar, toast, type PillBarItem } from "@dolphin/ui";
import { toggleMenuItemActiveAction } from "@/actions/catalog-items";
import { unsnoozeMenuItemAction } from "@/actions/catalog-snooze";
import { ScreenHeader, type ScreenAction } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { CategoriesTab } from "./CategoriesTab";
import { CategoryDialog } from "./CategoryDialog";
import { ImportMenuDialog } from "./ImportMenuDialog";
import { ItemsCatalogTab } from "./ItemsCatalogTab";
import { MenuItemSheet } from "./MenuItemSheet";
import { ModifierGroupDialog } from "./ModifierGroupDialog";
import { ModifiersTab } from "./ModifiersTab";
import { PricelistDialog } from "./PricelistDialog";
import { SnoozeItemDialog } from "./SnoozeItemDialog";
import { TaxDialog } from "./TaxDialog";
import { TaxesAndPricelistsTab } from "./TaxesAndPricelistsTab";
import type { CatalogMenuItemDto, CatalogWorkspaceData } from "./types";

type MenuTab = "items" | "categories" | "modifiers";
type EditorKind = "item" | "combo" | "category" | "modifier" | "pricelist" | "tax";

const TABS: PillBarItem[] = [
  { id: "items", label: "Platillos" },
  { id: "categories", label: esMxMessages.catalog.categories.title },
  { id: "modifiers", label: esMxMessages.catalog.modifiers.title },
];

const PRIMARY: Record<MenuTab | "pricing", { label: string; kind: EditorKind }> = {
  items: { label: esMxMessages.catalog.items.new, kind: "item" },
  categories: { label: esMxMessages.catalog.categories.new, kind: "category" },
  modifiers: { label: "Nuevo grupo", kind: "modifier" },
  pricing: { label: "Nueva lista de precios", kind: "pricelist" },
};

export function CatalogWorkspaceClient({
  data,
  screen,
}: {
  data: CatalogWorkspaceData;
  /** Prices and taxes are set once, so they open from Ajustes as a screen of their own. */
  screen: "menu" | "pricing";
}) {
  const router = useRouter();
  const [menuTab, setMenuTab] = useState<MenuTab>("items");
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<{ kind: EditorKind; id: string | null }>({
    kind: "item",
    id: null,
  });
  const [snoozeTarget, setSnoozeTarget] = useState<CatalogMenuItemDto | null>(null);
  const [importing, setImporting] = useState(false);
  const dishNames = useMemo(() => data.items.map((item) => item.name), [data.items]);
  const [changingAvailability, setChangingAvailability] = useState(false);
  const tab = screen === "pricing" ? "pricing" : menuTab;
  const primary = PRIMARY[tab];

  function openEditor(kind: EditorKind, id: string | null = null) {
    setEditor({ kind, id });
    setOpen(true);
  }

  async function changeAvailability(
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string,
  ) {
    setChangingAvailability(true);
    try {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    } catch {
      toast.error("No pudimos cambiar el platillo");
    } finally {
      setChangingAvailability(false);
    }
  }

  const editorProps = (...kinds: EditorKind[]) => ({
    open: open && kinds.includes(editor.kind),
    onOpenChange: setOpen,
  });
  const byId = <T extends { id: string }>(kind: EditorKind, rows: T[]): T | null =>
    editor.kind === kind ? (rows.find((row) => row.id === editor.id) ?? null) : null;

  /** With no dishes yet there is only one thing to do. */
  const startsEmpty = data.items.length === 0 && data.modifierGroups.length === 0;
  const actionsByTab: Partial<Record<typeof tab, ScreenAction[]>> = {
    items: [
      {
        id: "import",
        label: "Pegar desde Excel",
        icon: <ClipboardPaste className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => setImporting(true),
        // Loading the menu is the first job; afterwards it is rare.
        menuOnly: !startsEmpty,
      },
      {
        id: "combo",
        label: "Nuevo combo",
        icon: <Layers className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => openEditor("combo"),
        menuOnly: true,
      },
    ],
    pricing: [
      {
        id: "tax",
        label: esMxMessages.catalog.taxes.new,
        icon: <Percent className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => openEditor("tax"),
        menuOnly: true,
      },
    ],
  };

  return (
    <>
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
        <ScreenHeader
          title={screen === "pricing" ? "Precios e impuestos" : esMxMessages.catalog.title}
          backHref={screen === "pricing" ? "/app/configuracion" : undefined}
          primary={{
            label: primary.label,
            icon: <Plus className="h-4 w-4" aria-hidden="true" />,
            onSelect: () => openEditor(primary.kind),
          }}
          actions={actionsByTab[tab]}
        />

        {tab === "pricing" || startsEmpty ? null : (
          <PillBar
            items={TABS}
            value={tab}
            onValueChange={(id) => setMenuTab(id as MenuTab)}
            ariaLabel="Secciones de Menú"
            className="max-w-full self-start"
          />
        )}

        {tab === "items" ? (
          <ItemsCatalogTab data={data} onEdit={(id) => openEditor("item", id)} />
        ) : null}
        {tab === "categories" ? (
          <CategoriesTab
            kitchens={data.kitchens}
            categories={data.categories}
            courseTemplates={data.courseTemplates}
            onEdit={(id) => openEditor("category", id)}
          />
        ) : null}
        {tab === "modifiers" ? (
          <ModifiersTab
            modifierGroups={data.modifierGroups}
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

      <MenuItemSheet
        {...editorProps("item", "combo")}
        item={byId("item", data.items)}
        newItemType={editor.kind === "combo" ? "COMBO" : "CONSUMABLE"}
        categories={data.categories}
        taxes={data.taxes}
        modifierGroups={data.modifierGroups}
        comboChoices={data.items.filter((it) => it.itemType !== "COMBO" && it.isActive)}
        kitchens={data.kitchens}
        availability={{
          timezone: data.activeLocation.timezone,
          busy: changingAvailability,
          onSnooze: setSnoozeTarget,
          onUnsnooze: (item) =>
            changeAvailability(
              () => unsnoozeMenuItemAction({ menuItemId: item.id }),
              `Ya se puede pedir ${item.name}`,
            ),
          onActivate: (item) =>
            changeAvailability(
              () => toggleMenuItemActiveAction({ menuItemId: item.id, isActive: true }),
              `${item.name} volvió al menú`,
            ),
        }}
      />
      <SnoozeItemDialog
        item={snoozeTarget}
        locationName={data.activeLocation.name}
        onClose={() => setSnoozeTarget(null)}
      />
      <ImportMenuDialog
        open={importing}
        existingNames={dishNames}
        onClose={() => setImporting(false)}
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
  );
}
