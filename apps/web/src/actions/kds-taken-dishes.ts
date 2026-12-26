import type { TenantTxClient } from "@dolphin/db";
import { findDishStation } from "@/lib/dish-events";
import { isKitchenLineDone, selectKitchenLines } from "@/lib/kitchen-lines";
import { loadKitchenRouting } from "@/lib/kitchen-routing";
import type { TenantSessionContext } from "@/lib/session";

/** Dishes of an order still being cooked in kitchens where each cook takes their own. */
export async function loadSelfAssignDishes(
  tx: TenantTxClient,
  locationId: string,
  orderId: string,
  screenStationId: string | undefined,
) {
  const [routing, rows] = [
    await loadKitchenRouting(tx, locationId),
    await tx.posOrderLine.findMany({
      where: { orderId, qty: { gt: 0 }, kdsItemStatus: { not: "CANCELLED" } },
      select: {
        id: true,
        comboParentLineId: true,
        menuItemId: true,
        qty: true,
        completedQty: true,
        kdsItemStatus: true,
        takenByEmployeeId: true,
        takenByEmployee: { select: { fullName: true } },
        menuItem: { select: { categoryId: true } },
      },
    }),
  ];
  return selectKitchenLines(rows).map((row) => ({
    id: row.id,
    qty: Number(row.qty),
    isDone: isKitchenLineDone({
      qty: Number(row.qty),
      completedQty: Number(row.completedQty),
      kdsItemStatus: row.kdsItemStatus,
    }),
    takenById: row.takenByEmployeeId,
    takenByName: row.takenByEmployee?.fullName ?? null,
    isSelfAssign: findDishStation(routing, row, screenStationId)?.workMode === "SELF_ASSIGN",
  }));
}

/** Nobody finishes a dish that another cook has; it has to change hands first. */
export async function findDishesHeldByOthers(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  orderId: string,
  screenStationId: string | undefined,
  lineIds?: readonly string[],
): Promise<{ heldBy: string | null; freeLineIds: string[] }> {
  const dishes = await loadSelfAssignDishes(tx, ctx.location.id, orderId, screenStationId);
  const wanted = dishes.filter((dish) => !lineIds || lineIds.includes(dish.id));
  const isHeld = (dish: (typeof dishes)[number]) =>
    dish.isSelfAssign &&
    !dish.isDone &&
    dish.takenById !== null &&
    dish.takenById !== ctx.operator?.employeeId;
  return {
    heldBy: wanted.find(isHeld)?.takenByName ?? null,
    freeLineIds: wanted.filter((dish) => !isHeld(dish)).map((dish) => dish.id),
  };
}
