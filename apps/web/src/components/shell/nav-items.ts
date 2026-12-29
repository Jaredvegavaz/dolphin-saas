import {
  BookOpen,
  CalendarDays,
  ChartColumn,
  ChefHat,
  ClipboardList,
  ConciergeBell,
  CookingPot,
  CreditCard,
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
import { hasMemberPermission, type MemberRole } from "@dolphin/db/rbac";
import { esMxMessages } from "@/lib/i18n";
import type { RestaurantFeature } from "@/lib/restaurant-features";

export type AppNavIconKey =
  | "dashboard"
  | "ownerDay"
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
  | "finance"
  | "kitchens"
  | "printers"
  | "staff"
  | "settings";

export interface AppNavItemConfig {
  id: AppNavIconKey;
  label: string;
  href: string;
  icon: LucideIcon;
  keywords: string[];
  /** Hidden while the restaurant has this part of Dolphin turned off. */
  feature?: RestaurantFeature;
}

export const APP_HOME_NAV_ITEM: AppNavItemConfig = {
  id: "dashboard",
  label: esMxMessages.navigation.dashboard,
  href: "/app",
  icon: ChartColumn,
  keywords: ["inicio", "resumen", "sucursal", "panel", "ventas de hoy"],
};

export const APP_NAV_ITEMS: readonly AppNavItemConfig[] = [
  APP_HOME_NAV_ITEM,
  {
    id: "ownerDay",
    label: "Mi día",
    href: "/app/mi-dia",
    icon: CalendarDays,
    keywords: ["ventas", "reporte", "ganancia", "mejores horas", "sucursales", "semana"],
  },
  {
    id: "pos",
    label: esMxMessages.navigation.pos,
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
    feature: "tables",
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
    feature: "inventory",
    label: esMxMessages.navigation.inventory,
    href: "/app/inventario",
    icon: Package,
    keywords: ["insumos", "recetas", "stock", "existencias", "kardex", "escandallo", "costos"],
  },
  {
    id: "purchasing",
    feature: "inventory",
    label: esMxMessages.navigation.purchasing,
    href: "/app/compras",
    icon: Truck,
    keywords: ["compras", "proveedores", "ordenes de compra", "reorden", "recepcion"],
  },
  {
    id: "customers",
    feature: "customers",
    label: esMxMessages.navigation.customers,
    href: "/app/clientes",
    icon: UserCheck,
    keywords: ["crm", "lealtad", "clientes", "facturacion"],
  },
  {
    id: "finance",
    feature: "finance",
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
    keywords: [
      "ajustes",
      "configuracion",
      "sucursal",
      "ticket",
      "formas de pago",
      "propinas",
      "tienda en linea",
      "qr",
    ],
  },
];

/** What decides the menu: the person's job and the parts of Dolphin their restaurant uses. */
export interface NavAccess {
  memberRole: MemberRole;
  hiddenFeatures: readonly RestaurantFeature[];
}

/** Whoever runs the restaurant. Everyone else works in their own screen. */
export function canUseBackOffice(memberRole: MemberRole): boolean {
  return hasMemberPermission(memberRole, "canManageCatalog");
}

const MANAGER_ONLY = new Set<AppNavIconKey>([
  "dashboard",
  "menu",
  "purchasing",
  "staff",
  "kitchens",
  "settings",
]);

function canOpen(id: AppNavIconKey, memberRole: MemberRole): boolean {
  if (memberRole === "kitchen") return id === "kds";
  if (memberRole === "waiter") return id === "waiter";
  if (id === "finance" || id === "ownerDay") {
    return hasMemberPermission(memberRole, "canManageFinance");
  }
  if (MANAGER_ONLY.has(id)) return canUseBackOffice(memberRole);
  return true;
}

/** Every screen this person can open, for the search box. */
export function getVisibleAppNavItems({
  memberRole,
  hiddenFeatures,
}: NavAccess): readonly AppNavItemConfig[] {
  return APP_NAV_ITEMS.filter(
    (item) =>
      canOpen(item.id, memberRole) &&
      !(item.feature && hiddenFeatures.includes(item.feature)),
  );
}

/** What the restaurant looks at during the day. */
const DAILY_IDS: readonly AppNavIconKey[] = ["dashboard", "orders", "tables", "cash"];
/** What is prepared from time to time. Purchases live inside Inventario. */
const MANAGE_IDS: readonly AppNavIconKey[] = [
  "menu",
  "inventory",
  "staff",
  "customers",
  "finance",
];
/** Screens other people work in, offered next to the person's name. */
const WORK_SCREEN_IDS: readonly AppNavIconKey[] = ["waiter", "kds"];
/** The cashier's whole job, as tabs along the top. */
const REGISTER_IDS: readonly AppNavIconKey[] = ["pos", "orders", "tables", "cash"];
const REGISTER_MORE_IDS: readonly AppNavIconKey[] = ["customers", "inventory", "printers"];
const PHONE_BAR_IDS: readonly AppNavIconKey[] = ["dashboard", "pos", "orders", "tables"];
const PHONE_BAR_SIZE = 4;

export interface MainMenu {
  daily: readonly AppNavItemConfig[];
  manage: readonly AppNavItemConfig[];
  workScreens: readonly AppNavItemConfig[];
  sell: AppNavItemConfig | null;
  settings: AppNavItemConfig | null;
}

/** The menu holds what people open every week; kitchens and printers are set up in Ajustes. */
export function getMainMenu(access: NavAccess): MainMenu {
  const byId = new Map(getVisibleAppNavItems(access).map((item) => [item.id, item]));
  const pick = (ids: readonly AppNavIconKey[]) => ids.flatMap((id) => byId.get(id) ?? []);
  return {
    daily: pick(DAILY_IDS),
    manage: pick(MANAGE_IDS),
    workScreens: pick(WORK_SCREEN_IDS).filter(
      (item) => item.id !== "waiter" || !access.hiddenFeatures.includes("tables"),
    ),
    sell: byId.get("pos") ?? null,
    settings: byId.get("settings") ?? null,
  };
}

/** Tabs of the register, the same on every screen a cashier uses, and what they open rarely. */
export function getRegisterMenu(access: NavAccess): {
  tabs: readonly AppNavItemConfig[];
  more: readonly AppNavItemConfig[];
} {
  const byId = new Map(getVisibleAppNavItems(access).map((item) => [item.id, item]));
  const pick = (ids: readonly AppNavIconKey[]) => ids.flatMap((id) => byId.get(id) ?? []);
  return { tabs: pick(REGISTER_IDS), more: pick(REGISTER_MORE_IDS) };
}

/** Direct links of the phone bar and, apart, what goes under "Más". */
export function getPhoneMenu(access: NavAccess): {
  bar: readonly AppNavItemConfig[];
  more: readonly AppNavItemConfig[];
} {
  const { daily, manage, sell, settings } = getMainMenu(access);
  const all = [...(sell ? [sell] : []), ...daily, ...manage, ...(settings ? [settings] : [])];
  const preferred = PHONE_BAR_IDS.flatMap((id) => all.find((item) => item.id === id) ?? []);
  // A restaurant without tables gets its next daily screen in that spot.
  const bar = [...preferred, ...daily.filter((item) => !preferred.includes(item))].slice(
    0,
    PHONE_BAR_SIZE,
  );
  return { bar, more: all.filter((item) => !bar.includes(item)) };
}

/** Screens that live inside another entry of the menu. */
const SCREEN_OWNERS: readonly (readonly [prefix: string, owner: AppNavIconKey])[] = [
  ["/app/mi-dia", "dashboard"],
  ["/app/asistencia", "staff"],
  ["/app/alineacion", "staff"],
  ["/app/compras", "inventory"],
  ["/app/cocinas", "settings"],
  ["/app/impresoras", "settings"],
];

/** The menu entry that holds the current screen. */
export function resolveActiveNavId(pathname: string): AppNavIconKey {
  const owner = SCREEN_OWNERS.find(([prefix]) => pathname.startsWith(prefix));
  if (owner) return owner[1];
  const matched = APP_NAV_ITEMS.find(
    (item) => item.href !== "/app" && pathname.startsWith(item.href),
  );
  return matched?.id ?? "dashboard";
}
