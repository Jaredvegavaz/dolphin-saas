import {
  BookOpen,
  ChartColumn,
  ChefHat,
  ClipboardList,
  ConciergeBell,
  CookingPot,
  CreditCard,
  LayoutDashboard,
  LayoutGrid,
  MonitorSmartphone,
  Package,
  Printer,
  Settings,
  Truck,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { MemberRole } from "@dolphin/db";
import { esMxMessages } from "@/lib/i18n";

export type AppNavIconKey =
  | "dashboard"
  | "pos"
  | "kds"
  | "waiter"
  | "tables"
  | "orders"
  | "menu"
  | "cash"
  | "inventory"
  | "purchasing"
  | "customers"
  | "ownerDay"
  | "finance"
  | "kitchens"
  | "printers"
  | "staff"
  | "settings";

export interface AppNavItemConfig {
  id: AppNavIconKey;
  label: string;
  /** Used where the label would be cut, such as the phone bar. */
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  keywords: string[];
}

export const APP_HOME_NAV_ITEM: AppNavItemConfig = {
  id: "dashboard",
  label: esMxMessages.navigation.dashboard,
  href: "/app",
  icon: LayoutDashboard,
  keywords: ["inicio", "resumen", "sucursal", "panel"],
};

export const APP_NAV_ITEMS: readonly AppNavItemConfig[] = [
  APP_HOME_NAV_ITEM,
  {
    id: "pos",
    label: esMxMessages.navigation.pos,
    shortLabel: esMxMessages.navigation.posShort,
    href: "/pos",
    icon: MonitorSmartphone,
    keywords: ["vender", "pos", "punto de venta", "cobrar", "orden", "caja"],
  },
  {
    id: "kds",
    label: esMxMessages.navigation.kds,
    href: "/cocina",
    icon: ChefHat,
    keywords: ["cocina", "kds", "comandas", "estaciones", "pantalla"],
  },
  {
    id: "waiter",
    label: esMxMessages.navigation.waiter,
    href: "/meseros",
    icon: ConciergeBell,
    keywords: ["meseros", "salon", "comandera", "movil", "pwa"],
  },
  {
    id: "tables",
    label: esMxMessages.navigation.tables,
    href: "/app/mesas",
    icon: LayoutGrid,
    keywords: ["salon", "plano", "mesas", "comensales"],
  },
  {
    id: "orders",
    label: "Pedidos",
    href: "/app/pedidos",
    icon: ClipboardList,
    keywords: ["comandas", "ordenes", "pos", "cocina"],
  },
  {
    id: "menu",
    label: esMxMessages.navigation.menu,
    href: "/app/menu",
    icon: BookOpen,
    keywords: ["platillos", "productos", "categorias", "combos"],
  },
  {
    id: "cash",
    label: esMxMessages.navigation.cash,
    href: "/app/caja",
    icon: Wallet,
    keywords: ["caja", "turnos", "arqueo", "corte z", "efectivo"],
  },
  {
    id: "inventory",
    label: esMxMessages.navigation.inventory,
    href: "/app/inventario",
    icon: Package,
    keywords: ["insumos", "recetas", "stock", "existencias", "kardex", "escandallo", "costos"],
  },
  {
    id: "purchasing",
    label: esMxMessages.navigation.purchasing,
    href: "/app/compras",
    icon: Truck,
    keywords: ["compras", "proveedores", "ordenes de compra", "reorden", "recepcion"],
  },
  {
    id: "ownerDay",
    label: "Mi día",
    href: "/app/mi-dia",
    icon: ChartColumn,
    keywords: ["ventas", "reporte", "ganancia", "mejores horas", "sucursales", "hoy", "semana"],
  },
  {
    id: "customers",
    label: esMxMessages.navigation.customers,
    href: "/app/clientes",
    icon: UserCheck,
    keywords: ["crm", "lealtad", "clientes", "facturacion"],
  },
  {
    id: "finance",
    label: esMxMessages.navigation.finance,
    href: "/app/finanzas",
    icon: CreditCard,
    keywords: ["caja", "cfdi", "cortes", "reportes"],
  },
  {
    id: "kitchens",
    label: esMxMessages.navigation.kitchens,
    href: "/app/cocinas",
    icon: CookingPot,
    keywords: ["cocinas", "cocina fria", "cocina caliente", "barra", "estaciones", "pantallas"],
  },
  {
    id: "printers",
    label: esMxMessages.navigation.printers,
    href: "/app/impresoras",
    icon: Printer,
    keywords: ["impresoras", "tickets", "escpos", "webusb", "cola"],
  },
  {
    id: "staff",
    label: esMxMessages.navigation.staff,
    href: "/app/equipo",
    icon: Users,
    keywords: [
      "personal",
      "equipo",
      "empleados",
      "pin",
      "roles",
      "asistencia",
      "reloj",
      "checador",
      "turnos",
      "horarios",
      "alineacion",
      "nomina",
    ],
  },
  {
    id: "settings",
    label: esMxMessages.navigation.settings,
    href: "/app/configuracion",
    icon: Settings,
    keywords: ["ajustes", "fiscal", "impresora", "sucursales"],
  },
];

export interface AppNavGroupConfig {
  id: "operation" | "products" | "business" | "setup";
  label: string;
  itemIds: readonly AppNavIconKey[];
}

/** Sections of the main menu, by the job people do. "Inicio" stays above them. */
export const APP_NAV_GROUPS: readonly AppNavGroupConfig[] = [
  {
    id: "operation",
    label: esMxMessages.navigation.groups.operation,
    itemIds: ["pos", "tables", "orders", "kds", "waiter", "cash"],
  },
  {
    id: "products",
    label: esMxMessages.navigation.groups.products,
    itemIds: ["menu", "inventory", "purchasing"],
  },
  {
    id: "business",
    label: esMxMessages.navigation.groups.business,
    itemIds: ["ownerDay", "customers", "finance", "staff"],
  },
  {
    id: "setup",
    label: esMxMessages.navigation.groups.setup,
    itemIds: ["kitchens", "printers", "settings"],
  },
];

const WAITER_HIDDEN_NAV_IDS = new Set<AppNavIconKey>([
  "ownerDay",
  "cash",
  "inventory",
  "customers",
  "kitchens",
  "finance",
  "staff",
  "settings",
]);

const CASHIER_HIDDEN_NAV_IDS = new Set<AppNavIconKey>(["kitchens", "ownerDay"]);

/** Kitchen accounts live in /cocina; the main menu would send them back there. */
export function canUseMainMenu(memberRole: MemberRole): boolean {
  return memberRole !== "kitchen";
}

export function getVisibleAppNavItems(
  memberRole: MemberRole,
): readonly AppNavItemConfig[] {
  if (memberRole === "kitchen") {
    return APP_NAV_ITEMS.filter((item) => item.id === "kds");
  }
  if (memberRole === "waiter") {
    return APP_NAV_ITEMS.filter((item) => !WAITER_HIDDEN_NAV_IDS.has(item.id));
  }
  if (memberRole === "cashier") {
    return APP_NAV_ITEMS.filter((item) => !CASHIER_HIDDEN_NAV_IDS.has(item.id));
  }
  if (memberRole === "manager") {
    return APP_NAV_ITEMS.filter((item) => item.id !== "ownerDay");
  }
  return APP_NAV_ITEMS;
}

export interface VisibleNavGroup {
  id: AppNavGroupConfig["id"];
  label: string;
  items: readonly AppNavItemConfig[];
}

/** Menu sections for a role, without the ones that would be empty. */
export function getVisibleAppNavGroups(
  memberRole: MemberRole,
): readonly VisibleNavGroup[] {
  const visibleById = new Map(
    getVisibleAppNavItems(memberRole).map((item) => [item.id, item]),
  );
  return APP_NAV_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    items: group.itemIds.flatMap((id) => visibleById.get(id) ?? []),
  })).filter((group) => group.items.length > 0);
}

const MOBILE_PRIMARY_NAV_IDS: readonly AppNavIconKey[] = [
  "dashboard",
  "pos",
  "tables",
  "orders",
];

/** The phone bar's direct links; everything else is under "Más". */
export function getMobilePrimaryNavItems(
  memberRole: MemberRole,
): readonly AppNavItemConfig[] {
  return getVisibleAppNavItems(memberRole).filter((item) =>
    MOBILE_PRIMARY_NAV_IDS.includes(item.id),
  );
}

export function resolveActiveNavId(pathname: string): AppNavIconKey {
  if (pathname === "/app") return "dashboard";
  if (pathname.startsWith("/app/asistencia") || pathname.startsWith("/app/alineacion")) {
    return "staff";
  }
  const matched = APP_NAV_ITEMS.find(
    (item) => item.href !== "/app" && pathname.startsWith(item.href),
  );
  return matched?.id ?? "dashboard";
}
