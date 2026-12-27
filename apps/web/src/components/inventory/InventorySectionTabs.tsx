import { SectionTabs } from "@/components/screen/SectionTabs";

const SECTIONS = [
  { id: "stock", href: "/app/inventario", label: "Lo que tienes" },
  { id: "purchasing", href: "/app/compras", label: "Compras" },
];

/** Stock and purchases are two sides of the same work, under one menu entry. */
export function InventorySectionTabs({ active }: { active: "stock" | "purchasing" }) {
  return <SectionTabs label="Inventario" sections={SECTIONS} active={active} />;
}
