import { esMxMessages } from "@/lib/i18n";

export type AppNavIconKey =
  | "dashboard"
  | "tables"
  | "orders"
  | "menu"
  | "inventory"
  | "customers"
  | "finance"
  | "staff"
  | "settings";

export interface AppNavItemConfig {
  id: AppNavIconKey;
  label: string;
  href: string;
  keywords: string[];
}

export const APP_NAV_ITEMS: readonly AppNavItemConfig[] = [
  {
    id: "dashboard",
    label: esMxMessages.navigation.dashboard,
    href: "/app",
    keywords: ["inicio", "resumen", "sucursal", "panel"],
  },
  {
    id: "tables",
    label: esMxMessages.navigation.tables,
    href: "/app/mesas",
    keywords: ["salon", "plano", "mesas", "comensales"],
  },
  {
    id: "orders",
    label: "Pedidos",
    href: "/app/pedidos",
    keywords: ["comandas", "ordenes", "pos", "cocina"],
  },
  {
    id: "menu",
    label: esMxMessages.navigation.menu,
    href: "/app/menu",
    keywords: ["platillos", "productos", "categorias", "combos"],
  },
  {
    id: "inventory",
    label: esMxMessages.navigation.inventory,
    href: "/app/inventario",
    keywords: ["insumos", "recetas", "stock", "existencias"],
  },
  {
    id: "customers",
    label: esMxMessages.navigation.customers,
    href: "/app/clientes",
    keywords: ["crm", "lealtad", "clientes", "facturacion"],
  },
  {
    id: "finance",
    label: esMxMessages.navigation.finance,
    href: "/app/finanzas",
    keywords: ["caja", "cfdi", "cortes", "reportes"],
  },
  {
    id: "staff",
    label: "Equipo",
    href: "/app/equipo",
    keywords: ["personal", "empleados", "pin", "roles"],
  },
  {
    id: "settings",
    label: esMxMessages.navigation.settings,
    href: "/app/configuracion",
    keywords: ["ajustes", "fiscal", "impresora", "sucursales"],
  },
];

export function resolveActiveNavId(pathname: string): AppNavIconKey {
  if (pathname === "/app") return "dashboard";
  const matched = APP_NAV_ITEMS.find(
    (item) => item.href !== "/app" && pathname.startsWith(item.href),
  );
  return matched?.id ?? "dashboard";
}
