import type { KitchenWorkMode, TenantDbClient, TenantTxClient } from "@dolphin/db";

export interface KitchenPrinterTarget {
  id: string;
  name: string;
  paperSize: "MM_80" | "MM_58";
}

export interface KitchenStationTarget {
  id: string;
  name: string;
  workMode: KitchenWorkMode;
  /** Null when the kitchen works from its screen only. */
  printer: KitchenPrinterTarget | null;
}

export interface KitchenRouting {
  /** Active kitchens of the branch, oldest first. */
  stations: KitchenStationTarget[];
  stationIdByCategory: ReadonlyMap<string, string>;
  stationIdByItem: ReadonlyMap<string, string>;
  /** Prints the dishes that have no kitchen. */
  fallbackPrinter: KitchenPrinterTarget | null;
}

export async function loadKitchenRouting(
  db: TenantTxClient | TenantDbClient,
  locationId: string,
): Promise<KitchenRouting> {
  const stations = await db.kitchenStation.findMany({
    where: { locationId, isActive: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      workMode: true,
      printer: { select: { id: true, name: true, paperSize: true, isActive: true } },
      routes: { select: { categoryId: true, menuItemId: true } },
    },
  });
  const fallbackPrinter = await db.kitchenPrinter.findFirst({
    where: { locationId, useType: "PREPARATION", isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, paperSize: true },
  });

  const stationIdByCategory = new Map<string, string>();
  const stationIdByItem = new Map<string, string>();
  for (const station of stations) {
    for (const route of station.routes) {
      if (route.categoryId) stationIdByCategory.set(route.categoryId, station.id);
      if (route.menuItemId) stationIdByItem.set(route.menuItemId, station.id);
    }
  }

  return {
    stations: stations.map(({ id, name, workMode, printer }) => ({
      id,
      name,
      workMode,
      // A printer that is off hands its tickets to the main one instead of losing them.
      printer: printer && !printer.isActive ? fallbackPrinter : printer,
    })),
    stationIdByCategory,
    stationIdByItem,
    fallbackPrinter,
  };
}

/** The dish's own kitchen first, then its category's. Null: no kitchen, so every kitchen shows it. */
export function resolveKitchenStationId(
  routing: Pick<KitchenRouting, "stations" | "stationIdByCategory" | "stationIdByItem">,
  dish: { menuItemId: string; categoryId: string | null },
): string | null {
  if (routing.stations.length === 1) return routing.stations[0]!.id;
  return (
    routing.stationIdByItem.get(dish.menuItemId) ??
    (dish.categoryId ? routing.stationIdByCategory.get(dish.categoryId) : undefined) ??
    null
  );
}
