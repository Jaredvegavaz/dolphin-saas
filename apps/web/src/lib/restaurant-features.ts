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
  /** Where it shows up once it is on. */
  place: string;
}

export const RESTAURANT_FEATURE_INFO: readonly RestaurantFeatureInfo[] = [
  {
    id: "tables",
    title: "Mesas y meseros",
    description: "Plano del salón, cuentas por mesa y la pantalla de tus meseros.",
    place: "en el menú, en Mesas",
  },
  {
    id: "inventory",
    title: "Inventario y compras",
    description: "Cuánto te queda, cuánto cuesta cada platillo y qué hay que comprar.",
    place: "en el menú, en Inventario",
  },
  {
    id: "customers",
    title: "Clientes y puntos",
    description: "Quién te visita, sus puntos y tus cupones.",
    place: "en el menú, en Clientes",
  },
  {
    id: "schedules",
    title: "Horarios y asistencia",
    description: "Turnos de tu equipo, reloj checador y horas trabajadas.",
    place: "en Personal",
  },
  {
    id: "online",
    title: "Pedidos en línea",
    description: "Tu página para pedir, zonas de entrega y códigos QR.",
    place: "en Ajustes, en Página para pedir",
  },
  {
    id: "finance",
    title: "Finanzas",
    description: "Lo que vendes, lo que gastas y lo que te queda.",
    place: "en el menú, en Finanzas",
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
