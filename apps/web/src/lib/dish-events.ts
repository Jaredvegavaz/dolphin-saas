import {
  createId,
  type DishEventType,
  type KitchenWorkMode,
  type TenantTxClient,
} from "@dolphin/db";
import { cooksHoldDishes } from "./kitchen-lines";
import {
  loadKitchenRouting,
  resolveKitchenStationId,
  type KitchenRouting,
  type KitchenStationTarget,
} from "./kitchen-routing";
import type { TenantSessionContext } from "./session";

/** Whose screen records the event. Both null when the customer ordered by themselves. */
export interface DishEventAuthor {
  organizationId: string;
  locationId: string;
  employeeId: string | null;
  userId: string | null;
}

export interface DishEventOptions {
  /** Who cooked or carried it, only when the screen knows. */
  doneByEmployeeId?: string | null;
  /** Kitchen of the screen; used for the dishes that have no kitchen of their own. */
  stationId?: string;
  routing?: KitchenRouting;
}

export function dishEventAuthor(ctx: TenantSessionContext): DishEventAuthor {
  return {
    organizationId: ctx.organization.id,
    locationId: ctx.location.id,
    employeeId: ctx.operator?.employeeId ?? null,
    userId: ctx.actorUserId,
  };
}

/** Null whenever nobody told us who did it: the reports must never guess a name. */
export function resolveDishEventEmployee(
  type: DishEventType,
  input: {
    authorEmployeeId: string | null;
    doneByEmployeeId: string | null;
    /** Cook who took the dish. */
    takenByEmployeeId?: string | null;
    workMode: KitchenWorkMode;
  },
): string | null {
  switch (type) {
    case "SENT":
    case "CANCELLED":
    case "TAKEN":
    case "RELEASED":
      return input.authorEmployeeId;
    case "READY":
      if (input.workMode === "TEAM_NAMED") return input.doneByEmployeeId;
      // Each cook works on their own screen, so finishing a dish nobody took means they made it.
      if (cooksHoldDishes(input.workMode)) {
        return input.takenByEmployeeId ?? input.authorEmployeeId;
      }
      return null;
    case "ASSIGNED":
      return input.takenByEmployeeId ?? null;
    case "DELIVERED":
      return input.doneByEmployeeId;
    case "STARTED":
    case "REOPENED":
      return null;
  }
}

/** The dish's kitchen or, when it has none, the kitchen of the screen that touched it. */
export function findDishStation(
  routing: KitchenRouting,
  line: { menuItemId: string; menuItem: { categoryId: string | null } },
  screenStationId: string | undefined,
): KitchenStationTarget | null {
  const stationId =
    resolveKitchenStationId(routing, {
      menuItemId: line.menuItemId,
      categoryId: line.menuItem.categoryId,
    }) ?? screenStationId;
  return routing.stations.find((station) => station.id === stationId) ?? null;
}

/** Adds one row per dish. Entries without units are skipped. */
export async function recordDishEvents(
  tx: TenantTxClient,
  author: DishEventAuthor,
  type: DishEventType,
  entries: readonly { orderLineId: string; qty: number }[],
  options: DishEventOptions = {},
): Promise<void> {
  const counted = entries
    .map((entry) => ({ ...entry, qty: Math.round(entry.qty) }))
    .filter((entry) => entry.qty > 0);
  if (counted.length === 0) return;

  const routing = options.routing ?? (await loadKitchenRouting(tx, author.locationId));
  const lines = await tx.posOrderLine.findMany({
    where: { id: { in: counted.map((entry) => entry.orderLineId) } },
    select: {
      id: true,
      menuItemId: true,
      takenByEmployeeId: true,
      menuItem: { select: { categoryId: true } },
    },
  });
  const lineById = new Map(lines.map((line) => [line.id, line]));
  // One time for the whole group, so the history can show it as a single step.
  const createdAt = new Date();

  await tx.dishEvent.createMany({
    data: counted.flatMap((entry) => {
      const line = lineById.get(entry.orderLineId);
      if (!line) return [];
      const station = findDishStation(routing, line, options.stationId);
      const workMode = station?.workMode ?? "TEAM";
      return {
        id: createId(),
        organizationId: author.organizationId,
        locationId: author.locationId,
        orderLineId: line.id,
        type,
        qty: entry.qty,
        employeeId: resolveDishEventEmployee(type, {
          authorEmployeeId: author.employeeId,
          doneByEmployeeId: options.doneByEmployeeId ?? null,
          takenByEmployeeId: line.takenByEmployeeId,
          workMode,
        }),
        recordedByEmployeeId: author.employeeId,
        recordedByUserId: author.userId,
        stationId: station?.id ?? null,
        stationName: station?.name ?? null,
        workMode,
        createdAt,
      };
    }),
  });
}

/** The name tapped on the kitchen screen, only if that person works in this branch. */
export async function resolveCookId(
  tx: TenantTxClient,
  locationId: string,
  employeeId: string | undefined,
): Promise<string | null> {
  if (!employeeId) return null;
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, locationId, isActive: true },
    select: { id: true },
  });
  return employee?.id ?? null;
}
