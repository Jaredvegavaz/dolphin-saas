import { z } from "zod";

/** Parts of Dolphin a restaurant can do without. Selling, the menu and the register always stay. */
export const RESTAURANT_FEATURES = [
  "tables",
  "inventory",
  "customers",
  "schedules",
  "online",
  "finance",
] as const;

export type RestaurantFeature = (typeof RESTAURANT_FEATURES)[number];

export const restaurantFeatureSchema = z.enum(RESTAURANT_FEATURES);

export interface RestaurantFeatureInfo {
  id: RestaurantFeature;
  title: string;
  /** What the restaurant gets, in one line. */
  description: string;
  href: string;
}

export const RESTAURANT_FEATURE_INFO: readonly RestaurantFeatureInfo[] = [
  {
    id: "tables",
    title: "Mesas y meseros",
    description: "Plano del salón, cuentas por mesa y la pantalla de tus meseros.",
    href: "/app/mesas",
  },
  {
    id: "inventory",
    title: "Inventario y compras",
    description: "Cuánto te queda, cuánto cuesta cada platillo y qué hay que comprar.",
    href: "/app/inventario",
  },
  {
    id: "customers",
    title: "Clientes y puntos",
    description: "Quién te visita, sus puntos y tus cupones.",
    href: "/app/clientes",
  },
  {
    id: "schedules",
    title: "Horarios y asistencia",
    description: "Turnos de tu equipo, reloj checador y horas trabajadas.",
    href: "/app/asistencia",
  },
  {
    id: "online",
    title: "Pedidos en línea",
    description: "Tu página para pedir, zonas de entrega y códigos QR.",
    href: "/app/configuracion/tienda",
  },
  {
    id: "finance",
    title: "Finanzas",
    description: "Ingresos, gastos y utilidad del mes.",
    href: "/app/finanzas",
  },
];

/** Ignores values that this version no longer knows. */
export function parseHiddenFeatures(raw: readonly string[]): RestaurantFeature[] {
  return RESTAURANT_FEATURES.filter((feature) => raw.includes(feature));
}

export type ServiceStyle = "tables" | "counter" | "delivery";

/** A new restaurant starts with what it needs to sell and turns the rest on when it wants it. */
export function hiddenFeaturesForNewRestaurant(
  styles: readonly ServiceStyle[],
): RestaurantFeature[] {
  return RESTAURANT_FEATURES.filter((feature) => {
    if (feature === "tables") return !styles.includes("tables");
    if (feature === "online") return !styles.includes("delivery");
    return true;
  });
}
