import {
  createId,
  withTenantTransaction,
  type Prisma,
  type TenantContext,
  type TenantTxClient,
} from "@dolphin/db";
import { getEffectivePrepTimeMinutes } from "@dolphin/domain";
import { loadCooksOnDuty } from "./cooks-on-duty";
import { planDishAssignments } from "./dish-assignment";
import { findDishStation, recordDishEvents } from "./dish-events";
import { isKitchenLineDone, selectKitchenLines } from "./kitchen-lines";
import { loadKitchenRouting, type KitchenRouting } from "./kitchen-routing";
import { lockKitchenStation, lockOrder } from "./order-locks";

const RECENT_MS = 24 * 60 * 60 * 1000;

const dishSelect = {
  id: true,
  orderId: true,
  comboParentLineId: true,
  menuItemId: true,
  productNameSnapshot: true,
  qty: true,
  completedQty: true,
  kdsItemStatus: true,
  takenByEmployeeId: true,
  menuItem: {
    select: {
      categoryId: true,
      prepTimeMinutes: true,
      category: { select: { name: true } },
    },
  },
} satisfies Prisma.PosOrderLineSelect;

type DishRow = Prisma.PosOrderLineGetPayload<{ select: typeof dishSelect }>;

const pendingDishWhere = {
  qty: { gt: 0 },
  kdsItemStatus: { in: ["PENDING", "IN_PREP"] },
} satisfies Prisma.PosOrderLineWhereInput;

function isPending(row: DishRow): boolean {
  return !isKitchenLineDone({
    qty: Number(row.qty),
    completedQty: Number(row.completedQty),
    kdsItemStatus: row.kdsItemStatus,
  });
}

function pendingMinutes(row: DishRow): number {
  const minutes = getEffectivePrepTimeMinutes(
    row.productNameSnapshot,
    row.menuItem.category?.name ?? null,
    row.menuItem.prepTimeMinutes,
  );
  return minutes * Math.max(0, Number(row.qty) - Number(row.completedQty));
}

export interface AssignmentScope {
  organizationId: string;
  locationId: string;
}

/**
 * Gives the free dishes among `lineIds` to whoever has the least pending work, only in the
 * kitchens where Dolphin shares them out. The caller holds the order's lock. With nobody on duty
 * the dishes stay free and any cook can take them.
 */
export async function assignFreeDishes(
  tx: TenantTxClient,
  scope: AssignmentScope,
  input: {
    orderId: string;
    lineIds: readonly string[];
    routing: KitchenRouting;
    /** Kitchen of the screen, for the dishes that have none of their own. */
    stationId?: string;
    exceptEmployeeId?: string;
  },
): Promise<void> {
  const { routing } = input;
  if (!routing.stations.some((station) => station.workMode === "AUTO_ASSIGN")) return;
  const orderRows = await tx.posOrderLine.findMany({
    where: { orderId: input.orderId },
    select: dishSelect,
  });
  const free = selectKitchenLines(orderRows).filter(
    (row) =>
      input.lineIds.includes(row.id) &&
      Number(row.qty) > 0 &&
      row.kdsItemStatus !== "CANCELLED" &&
      row.takenByEmployeeId === null &&
      isPending(row),
  );

  // Always in the same order, so two orders sent at once cannot block each other.
  const stations = routing.stations
    .filter((station) => station.workMode === "AUTO_ASSIGN")
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const station of stations) {
    const dishes = free.filter(
      (row) => findDishStation(routing, row, input.stationId)?.id === station.id,
    );
    if (dishes.length === 0) continue;
    await lockKitchenStation(tx, station.id);
    const cookIds = (await loadCooksOnDuty(tx, scope.locationId, station.id)).filter(
      (id) => id !== input.exceptEmployeeId,
    );
    if (cookIds.length === 0) continue;

    const [held, recent] = [
      await tx.posOrderLine.findMany({
        where: {
          ...pendingDishWhere,
          takenByEmployeeId: { in: cookIds },
          order: {
            locationId: scope.locationId,
            state: { not: "CANCELLED" },
            isRefund: false,
            kdsStatus: { in: ["PENDING", "IN_PREP"] },
          },
        },
        select: dishSelect,
      }),
      await tx.dishEvent.groupBy({
        by: ["employeeId"],
        where: {
          employeeId: { in: cookIds },
          type: { in: ["ASSIGNED", "TAKEN"] },
          createdAt: { gte: new Date(Date.now() - RECENT_MS) },
        },
        _max: { createdAt: true },
      }),
    ];
    const plan = planDishAssignments(
      cookIds.map((employeeId) => {
        const theirs = held.filter((row) => row.takenByEmployeeId === employeeId && isPending(row));
        return {
          employeeId,
          pendingMinutes: theirs.reduce((sum, row) => sum + pendingMinutes(row), 0),
          hasThisOrder: theirs.some((row) => row.orderId === input.orderId),
          lastDishAt: recent.find((row) => row.employeeId === employeeId)?._max.createdAt ?? null,
        };
      }),
      dishes.map((row) => ({ id: row.id, minutes: pendingMinutes(row) })),
    );
    for (const cookId of new Set(plan.values())) {
      await tx.posOrderLine.updateMany({
        where: { id: { in: dishes.map((d) => d.id).filter((id) => plan.get(id) === cookId) } },
        data: { takenByEmployeeId: cookId },
      });
    }
    // No author: it was Dolphin, not whoever sent the order.
    await recordDishEvents(
      tx,
      {
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        employeeId: null,
        userId: null,
      },
      "ASSIGNED",
      dishes.map((row) => ({
        orderLineId: row.id,
        qty: Number(row.qty) - Number(row.completedQty),
      })),
      { routing, stationId: station.id },
    );
  }
}

/**
 * Somebody left or changed kitchens: what they had pending goes to whoever stays. Call it after
 * saving the change, never inside that transaction. It must not undo a clock-out, so it does not
 * throw; a dish that could not be moved can still be taken by hand.
 */
export async function handOverDishes(
  tenantCtx: TenantContext,
  scope: AssignmentScope,
  employeeId: string,
): Promise<void> {
  try {
    const orders = await withTenantTransaction(tenantCtx, async (tx) => {
      const routing = await loadKitchenRouting(tx, scope.locationId);
      if (!routing.stations.some((station) => station.workMode === "AUTO_ASSIGN")) return [];
      return tx.posOrder.findMany({
        where: {
          locationId: scope.locationId,
          state: { not: "CANCELLED" },
          kdsStatus: { in: ["PENDING", "IN_PREP"] },
          lines: { some: { ...pendingDishWhere, takenByEmployeeId: employeeId } },
        },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
    });
    // One transaction per order, so this never holds two orders at the same time.
    for (const order of orders) {
      await withTenantTransaction(tenantCtx, (tx) =>
        handOverOrder(tx, scope, order.id, employeeId),
      );
    }
  } catch (error) {
    console.error("[kitchen] could not hand over dishes", error);
  }
}

async function handOverOrder(
  tx: TenantTxClient,
  scope: AssignmentScope,
  orderId: string,
  employeeId: string,
): Promise<void> {
  await lockOrder(tx, orderId);
  const routing = await loadKitchenRouting(tx, scope.locationId);
  const rows = await tx.posOrderLine.findMany({
    where: { ...pendingDishWhere, orderId, takenByEmployeeId: employeeId },
    select: dishSelect,
  });
  const leaving: string[] = [];
  for (const row of rows.filter(isPending)) {
    const station = findDishStation(routing, row, undefined);
    if (station?.workMode !== "AUTO_ASSIGN") continue;
    // Still works there, for example when only the hours of the shift changed.
    if ((await loadCooksOnDuty(tx, scope.locationId, station.id)).includes(employeeId)) continue;
    leaving.push(row.id);
  }
  if (leaving.length === 0) return;
  await tx.posOrderLine.updateMany({
    where: { id: { in: leaving } },
    data: { takenByEmployeeId: null },
  });
  await assignFreeDishes(tx, scope, {
    orderId,
    lineIds: leaving,
    routing,
    exceptEmployeeId: employeeId,
  });
  await tx.realtimeEvent.create({
    data: {
      id: createId(),
      organizationId: scope.organizationId,
      locationId: scope.locationId,
      channel: "kds",
      eventType: "kds.item_progress",
      entityId: orderId,
      payloadJson: { orderId },
    },
  });
}
