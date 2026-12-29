"use server";

import { getTenantDb, withTenantTransaction } from "@dolphin/db";
import { readOrderBalance } from "@/components/pos/order-balance";
import { getOrderTitleWithFolio } from "@/components/pos/order-title";
import { formatMxn, type PosActionResult } from "@/components/pos/types";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import { offlineSaleSchema, type OfflineSaleInput } from "@/schemas/pos";
import { settleOrderAction } from "./pos-checkout";
import { writePosAuditLog } from "./pos-engine";
import { addOrderItemAction } from "./pos-order-items";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { openOrCreateOrderAction } from "./pos-orders";

type Outcome = { orderId: string | null; error: string | null };

/** Builds the account of a sale that was born without internet. Safe to repeat. */
async function rebuildAccount(ctx: TenantSessionContext, sale: OfflineSaleInput): Promise<Outcome> {
  const db = getTenantDb(ctx.tenantCtx);
  const known = await db.posOrder.findFirst({
    where: { uuid: sale.id, locationId: ctx.location.id },
    select: { id: true, state: true, lines: { select: { uuid: true } } },
  });
  let orderId = known?.id ?? null;
  if (!orderId) {
    const opened = await openOrCreateOrderAction({
      serviceType: "TAKEOUT",
      guestCount: 1,
      clientUuid: sale.id,
    });
    if (!opened.ok) return { orderId: null, error: opened.error };
    orderId = opened.data.order.id;
  }
  if (known && known.state !== "DRAFT") return { orderId, error: null };

  const registered = new Set(known?.lines.map((line) => line.uuid));
  for (const item of sale.items) {
    if (item.clientUuid && registered.has(item.clientUuid)) continue;
    const added = await addOrderItemAction({ ...item, orderId });
    if (!added.ok) {
      return {
        orderId,
        error: `${added.error}. La cuenta quedó abierta: complétala y cóbrala a mano`,
      };
    }
  }

  const order = await loadOrderDetailDto(db, ctx, orderId);
  if (!order) return { orderId, error: "No pudimos cargar la cuenta" };
  const { billCents } = readOrderBalance(order);
  if (billCents !== sale.billCents) {
    return {
      orderId,
      error: `Cambió un precio: ahora suma ${formatMxn(billCents)} y cobraste ${formatMxn(sale.billCents)}. La cuenta quedó abierta como ${getOrderTitleWithFolio(order)}`,
    };
  }
  return { orderId, error: null };
}

async function registerSale(ctx: TenantSessionContext, sale: OfflineSaleInput): Promise<Outcome> {
  const account = sale.orderId
    ? { orderId: sale.orderId, error: null }
    : await rebuildAccount(ctx, sale);
  if (!account.orderId || account.error) return account;
  const settled = await settleOrderAction({
    orderId: account.orderId,
    payments: sale.payments,
    // Somebody may have added a dish on another device; what is left stays to be charged.
    allowPartial: sale.orderId !== null,
    takenAtIso: sale.takenAtIso,
  });
  return { orderId: account.orderId, error: settled.ok ? null : settled.error };
}

/** Registers a charge made without internet. Either way it is written down for the owner. */
export async function recordOfflineSaleAction(
  rawInput: OfflineSaleInput,
): Promise<PosActionResult<{ orderId: string }>> {
  const parsed = offlineSaleSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "No pudimos leer este cobro" };
  const sale = parsed.data;

  const ctx = await requireTenantContext();
  if (sale.locationId !== ctx.location.id) {
    return { ok: false, error: "Este cobro es de otra sucursal. Cámbiate a ella para registrarlo" };
  }

  const { orderId, error } = await registerSale(ctx, sale);
  if (orderId) {
    await withTenantTransaction(ctx.tenantCtx, (tx) =>
      writePosAuditLog(tx, ctx, {
        action: error ? "order.offline_sale_needs_review" : "order.offline_sale_registered",
        entityType: "PosOrder",
        entityId: orderId,
        metadata: {
          takenAt: sale.takenAtIso,
          personName: sale.personName,
          billCents: sale.billCents,
          ...(error ? { error } : {}),
        },
      }),
    );
  }
  if (error || !orderId) return { ok: false, error: error ?? "No pudimos registrar el cobro" };
  return { ok: true, data: { orderId } };
}
