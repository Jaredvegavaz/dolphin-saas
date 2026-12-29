import { getTenantDb } from "@dolphin/db";
import { readOrderBalance } from "@/components/pos/order-balance";
import type { OpenAccountDto } from "@/components/pos/types";
import type { TenantSessionContext } from "./session";

const MAX_ACCOUNTS = 200;

/** Every account still to be charged in the branch, the newest first. */
export async function loadOpenAccounts(ctx: TenantSessionContext) {
  const orders = await getTenantDb(ctx.tenantCtx).posOrder.findMany({
    where: { locationId: ctx.location.id, state: "DRAFT" },
    orderBy: { createdAt: "desc" },
    take: MAX_ACCOUNTS,
    include: {
      table: { select: { name: true } },
      payments: { select: { status: true, isChange: true, amountCents: true, tipCents: true } },
    },
  });
  const accounts = orders.map(
    (order): OpenAccountDto => ({
      id: order.id,
      orderNumber: order.orderNumber,
      dailyFolio: order.dailyFolio,
      createdAtIso: order.createdAt.toISOString(),
      serviceType: order.serviceType,
      tableName: order.table?.name ?? null,
      customerName: order.customerName,
      pendingCents: readOrderBalance(order).pendingCents,
    }),
  );
  return { orders, accounts };
}
