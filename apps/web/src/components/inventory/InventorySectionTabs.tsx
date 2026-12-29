import { SectionTabs } from "@/components/screen/SectionTabs";

export const INVENTORY_TABS = ["stock", "recipes", "counts"] as const;
export type InventoryTab = (typeof INVENTORY_TABS)[number];

const SECTIONS: readonly { id: InventoryTab | "purchasing"; href: string; label: string }[] = [
  { id: "stock", href: "/app/inventario", label: "Insumos" },
  { id: "recipes", href: "/app/inventario?ver=recipes", label: "Recetas" },
  { id: "counts", href: "/app/inventario?ver=counts", label: "Conteos" },
  { id: "purchasing", href: "/app/compras", label: "Compras" },
];

/** Stock, recipes, counts and purchases: the same work, under one menu entry and one row. */
export function InventorySectionTabs({
  active,
  openCounts,
  onSelect,
}: {
  active: InventoryTab | "purchasing";
  openCounts?: number;
  /** Given by the inventory screen, which already has its three parts loaded. */
  onSelect?: (tab: InventoryTab) => void;
}) {
  const sections = SECTIONS.map(({ id, ...section }) => ({
    id,
    ...section,
    count: id === "counts" ? openCounts : undefined,
    onSelect: onSelect && id !== "purchasing" ? () => onSelect(id) : undefined,
  }));
  return <SectionTabs label="Inventario" sections={sections} active={active} />;
}
