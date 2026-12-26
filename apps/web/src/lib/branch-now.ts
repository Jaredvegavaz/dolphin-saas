import { getTenantDb } from "@dolphin/db";
import { kdsActiveOrderWhere } from "@/actions/kds-queries";
import type { TenantSessionContext } from "@/lib/session";
import { unprintedJobsWhere } from "@/schemas/printing";

export interface BranchNowSummary {
  openOrders: number;
  occupiedTables: number;
  totalTables: number;
  kitchenOrders: number;
  shift: { openedAtIso: string } | null;
  lowStockItems: number;
  unprintedTickets: number;
  attendanceToValidate: number;
}

/** What is happening in the active branch at this moment, for the home page. */
export async function getBranchNowSummary(
  ctx: TenantSessionContext,
): Promise<BranchNowSummary> {
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;
  const openOrder = { locationId, state: "DRAFT", isRefund: false } as const;

  const [
    openOrders,
    occupied,
    totalTables,
    kitchenOrders,
    shift,
    stockItems,
    unprintedTickets,
    attendanceToValidate,
  ] = await Promise.all([
    db.posOrder.count({ where: openOrder }),
    db.restaurantTable.count({
      where: { locationId, isActive: true, orders: { some: openOrder } },
    }),
    db.restaurantTable.count({ where: { locationId, isActive: true } }),
    db.posOrder.count({ where: kdsActiveOrderWhere(locationId) }),
    db.posSession.findFirst({
      where: { locationId, state: "OPENED" },
      orderBy: { openedAt: "desc" },
      select: { openedAt: true },
    }),
    db.inventoryItem.findMany({
      where: { isActive: true, branchStates: { some: { locationId } } },
      select: {
        branchStates: { where: { locationId }, select: { onHandQty: true } },
        reorderRules: { where: { locationId, isActive: true }, select: { minQty: true } },
      },
    }),
    db.printJob.count({ where: unprintedJobsWhere(locationId) }),
    db.attendanceRecord.count({ where: { locationId, state: "DRAFT" } }),
  ]);

  // Same rule as Inventario: negative, or below the sum of its minimums.
  const lowStockItems = stockItems.filter((item) => {
    const onHand = Number(item.branchStates[0]?.onHandQty ?? 0);
    const minimum = item.reorderRules.reduce((sum, rule) => sum + Number(rule.minQty), 0);
    return onHand < 0 || (item.reorderRules.length > 0 && onHand < minimum);
  }).length;

  return {
    openOrders,
    occupiedTables: occupied,
    totalTables,
    kitchenOrders,
    shift: shift?.openedAt ? { openedAtIso: shift.openedAt.toISOString() } : null,
    lowStockItems,
    unprintedTickets,
    attendanceToValidate,
  };
}
