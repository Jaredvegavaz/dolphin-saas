import {
  ChefHat,
  Clock,
  ConciergeBell,
  CreditCard,
  LayoutDashboard,
  MonitorSmartphone,
  Package,
  Printer,
  Settings,
  Truck,
  UserCheck,
  Users,
  UtensilsCrossed,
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
  | "finance"
  | "printers"
  | "staff"
  | "hr"
  | "settings";

export interface AppNavItemConfig {
  id: AppNavIconKey;
  label: string;
  href: string;
  icon: LucideIcon;
  keywords: string[];
}

export const APP_NAV_ITEMS: readonly AppNavItemConfig[] = [
  {
    id: "dashboard",
    label: esMxMessages.navigation.dashboard,
    href: "/app",
    icon: LayoutDashboard,
    keywords: ["inicio", "resumen", "sucursal", "panel"],
  },
  {
    id: "pos",
    label: esMxMessages.navigation.pos,
    href: "/pos",
    icon: MonitorSmartphone,
    keywords: ["pos", "punto de venta", "cobrar", "orden", "caja"],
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
    icon: UtensilsCrossed,
    keywords: ["salon", "plano", "mesas", "comensales"],
  },
  {
    id: "orders",
    label: "Pedidos",
    href: "/app/pedidos",
    icon: ChefHat,
    keywords: ["comandas", "ordenes", "pos", "cocina"],
  },
  {
    id: "menu",
    label: esMxMessages.navigation.menu,
    href: "/app/menu",
    icon: UtensilsCrossed,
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
    keywords: ["insumos", "recetas", "stock", "existencias"],
  },
  {
    id: "purchasing",
    label: esMxMessages.navigation.purchasing,
    href: "/app/compras",
    icon: Truck,
    keywords: ["compras", "proveedores", "ordenes de compra", "reorden", "recepcion"],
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
    id: "printers",
    label: esMxMessages.navigation.printers,
    href: "/app/impresoras",
    icon: Printer,
    keywords: ["impresoras", "tickets", "escpos", "webusb", "cola"],
  },
  {
    id: "staff",
    label: "Equipo",
    href: "/app/equipo",
    icon: Users,
    keywords: ["personal", "empleados", "pin", "roles"],
  },
  {
    id: "hr",
    label: esMxMessages.navigation.hr,
    href: "/app/asistencia",
    icon: Clock,
    keywords: ["asistencia", "reloj", "checador", "turnos", "horarios", "nomina", "pin"],
  },
  {
    id: "settings",
    label: esMxMessages.navigation.settings,
    href: "/app/configuracion",
    icon: Settings,
    keywords: ["ajustes", "fiscal", "impresora", "sucursales"],
  },
];

const WAITER_HIDDEN_NAV_IDS = new Set<AppNavIconKey>([
  "cash",
  "finance",
  "staff",
  "settings",
]);

export function getVisibleAppNavItems(
  memberRole: MemberRole,
): readonly AppNavItemConfig[] {
  if (memberRole === "kitchen") {
    return APP_NAV_ITEMS.filter((item) => item.id === "kds");
  }
  if (memberRole === "waiter") {
    return APP_NAV_ITEMS.filter((item) => !WAITER_HIDDEN_NAV_IDS.has(item.id));
  }
  return APP_NAV_ITEMS;
}

export function resolveActiveNavId(pathname: string): AppNavIconKey {
  if (pathname === "/app") return "dashboard";
  const matched = APP_NAV_ITEMS.find(
    (item) => item.href !== "/app" && pathname.startsWith(item.href),
  );
  return matched?.id ?? "dashboard";
}
