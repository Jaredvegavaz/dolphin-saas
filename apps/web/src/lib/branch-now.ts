import { getTenantDb } from "@dolphin/db";
import { kdsActiveOrderWhere } from "@/actions/kds-queries";
import type { TenantSessionContext } from "@/lib/session";

export interface BranchNowSummary {
  openOrders: number;
  occupiedTables: number;
  totalTables: number;
  kitchenOrders: number;
  shift: { openedAtIso: string } | null;
}

/** What is happening in the active branch at this moment, for the home page. */
export async function getBranchNowSummary(
  ctx: TenantSessionContext,
): Promise<BranchNowSummary> {
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;
  const openOrder = { locationId, state: "DRAFT", isRefund: false } as const;

  const [openOrders, occupied, totalTables, kitchenOrders, shift] =
    await Promise.all([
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
    ]);

  return {
    openOrders,
    occupiedTables: occupied,
    totalTables,
    kitchenOrders,
    shift: shift?.openedAt
      ? { openedAtIso: shift.openedAt.toISOString() }
      : null,
  };
}
