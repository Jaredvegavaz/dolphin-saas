"use server";

import { getTenantDb } from "@dolphin/db";
import type { OpenAccountDto, PosOrderDetailDto } from "@/components/pos/types";
import { loadOpenAccounts } from "@/lib/open-accounts";
import { requireTenantContext } from "@/lib/session";
import { loadOrderDetailDto } from "./pos-order-serializer";

/** What changes in the register while others work: the open accounts and the one on screen. */
export async function fetchOpenAccountsAction(
  orderId: string | null,
): Promise<{ accounts: OpenAccountDto[]; order: PosOrderDetailDto | null }> {
  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);
  const [{ accounts }, order] = await Promise.all([
    loadOpenAccounts(ctx),
    orderId ? loadOrderDetailDto(db, ctx, String(orderId)) : null,
  ]);
  return { accounts, order: order?.state === "DRAFT" ? order : null };
}
