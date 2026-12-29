"use server";

import { revalidatePath } from "next/cache";
import { createId, withTenantTransaction, type TenantTxClient } from "@dolphin/db";
import { formatMxn, type PosActionResult, type PosOrderDetailDto } from "@/components/pos/types";
import { recordCookedDishWaste } from "@/lib/inventory/backflush";
import { dispatchToKitchens, kitchenScopeFromSession } from "@/lib/kitchen-dispatch";
import { loadOrderAllowance, requireManagerApproval } from "@/lib/manager-approval";
import {
  assertStillCoversPayments,
  OrderRuleError,
  readBillCents,
  recordOrderAdjustment,
} from "@/lib/order-adjustments";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import {
  voidOrderAccountSchema,
  voidOrderLineSchema,
  type VoidOrderAccountInput,
  type VoidOrderLineInput,
} from "@/schemas/order-adjustments";
import { hasEffectivePosPermission, writePosAuditLog } from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { recalculateOrderTotals } from "./pos-pricing-engine";

const EPSILON = 0.0001;
const NO_TAKE_ORDERS = "Tu puesto no permite cambiar cuentas";
const NEEDS_REASON = "Escribe por qué se cancela";

function revalidateVoidPaths(tableId: string | null): void {
  for (const path of ["/meseros", "/cocina", "/app/mesas", "/app/pedidos", "/pos"]) {
    revalidatePath(path);
  }
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

interface SentLine {
  id: string;
  productNameSnapshot: string;
  prepLines: readonly { deltaQty: { toString(): string } }[];
}

function sentUnits(line: Pick<SentLine, "prepLines">): number {
  return line.prepLines.reduce((sum, prep) => sum + Number(prep.deltaQty), 0);
}

async function tellKitchens(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  order: {
    id: string;
    dailyFolio: number;
    serviceType: string;
    table: { name: string } | null;
    _count: { prepOrders: number };
  },
  cancelled: readonly { line: SentLine; units: number }[],
  reason: string,
): Promise<void> {
  await dispatchToKitchens(tx, kitchenScopeFromSession(ctx), {
    orderId: order.id,
    dailyFolio: order.dailyFolio,
    serviceType: order.serviceType,
    tableName: order.table?.name ?? null,
    lines: cancelled.map(({ line, units }) => ({
      orderLineId: line.id,
      name: line.productNameSnapshot,
      deltaQty: -units,
      modifiersText: null,
      note: reason,
    })),
    ticketKind: "DELTA",
    roundNumber: order._count.prepOrders + 1,
    allergyAlerts: [],
    orderKitchenNote: null,
  });
}

/** Takes units off a bill. What the kitchen already had needs a reason, and maybe a manager. */
export async function voidOrderLineAction(
  rawInput: VoidOrderLineInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = voidOrderLineSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }
  const ctx = await requireTenantContext();
  if (!hasEffectivePosPermission(ctx, "canTakeOrders")) return { ok: false, error: NO_TAKE_ORDERS };
  const { orderId, lineId, keepQty, wasCooked, managerPin } = parsed.data;
  const reason = parsed.data.reason ?? null;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: orderId, locationId: ctx.location.id, state: "DRAFT" },
        select: {
          id: true,
          dailyFolio: true,
          serviceType: true,
          table: { select: { name: true } },
          _count: { select: { prepOrders: true } },
        },
      });
      if (!order) throw new OrderRuleError("Esta cuenta ya no está abierta");
      const line = await tx.posOrderLine.findFirst({
        where: { id: lineId, orderId, comboParentLineId: null },
        select: {
          id: true,
          menuItemId: true,
          qty: true,
          productNameSnapshot: true,
          prepLines: { select: { deltaQty: true } },
          comboChildLines: { select: { menuItemId: true } },
        },
      });
      if (!line) throw new OrderRuleError("Ese platillo ya no está en la cuenta");
      if (keepQty >= Number(line.qty)) {
        throw new OrderRuleError("La cuenta cambió. Revisa cuántos quedan y vuelve a intentar");
      }

      const sentQty = sentUnits(line);
      const units = Math.max(0, sentQty - keepQty);
      const isSent = units > EPSILON;
      let approvedByEmployeeId: string | null = null;
      if (isSent) {
        if (!reason) throw new OrderRuleError(NEEDS_REASON);
        const approval = await requireManagerApproval(tx, ctx, {
          allowedAlone: (await loadOrderAllowance(tx, ctx)).canVoidAlone,
          managerPin,
        });
        if (!approval.ok) throw new OrderRuleError(approval.error);
        approvedByEmployeeId = approval.approvedByEmployeeId;
      }

      const before = await readBillCents(tx, orderId);
      if (keepQty === 0 && sentQty < EPSILON) {
        await tx.posOrderLine.delete({ where: { id: line.id } });
      } else {
        await tx.posOrderLine.updateMany({
          where: { OR: [{ id: line.id }, { comboParentLineId: line.id }] },
          data: { qty: keepQty, ...(keepQty === 0 ? { kdsItemStatus: "CANCELLED" } : {}) },
        });
      }
      await recalculateOrderTotals(tx, ctx, orderId);
      const after = await readBillCents(tx, orderId);
      assertStillCoversPayments(after);

      if (isSent && reason) {
        await tellKitchens(tx, ctx, order, [{ line, units }], reason);
        await recordOrderAdjustment(tx, ctx, {
          orderId,
          kind: "DISH_VOID",
          orderLineId: line.id,
          description: `${units}× ${line.productNameSnapshot}`,
          amountCents: before.billCents - after.billCents,
          wasCooked,
          reason,
          approvedByEmployeeId,
        });
      }

      const dto = await loadOrderDetailDto(tx, ctx, orderId);
      if (!dto) throw new OrderRuleError("No pudimos cargar la cuenta");
      const waste =
        isSent && wasCooked
          ? [line, ...line.comboChildLines].map(({ menuItemId }) => ({ menuItemId, qty: units }))
          : [];
      return { order: dto, waste };
    });

    await recordCookedDishWaste(ctx.tenantCtx, {
      orderId,
      dishes: res.waste,
      notes: `Platillo cancelado, cuenta ${res.order.orderNumber}`,
    });
    revalidateVoidPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch (error) {
    if (error instanceof OrderRuleError) return { ok: false, error: error.message };
    return { ok: false, error: "No pudimos cancelar el platillo" };
  }
}

/** Closes a bill nobody will pay. An empty one closes without questions. */
export async function voidOrderAccountAction(
  rawInput: VoidOrderAccountInput,
): Promise<PosActionResult<{ orderId: string }>> {
  const parsed = voidOrderAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }
  const ctx = await requireTenantContext();
  if (!hasEffectivePosPermission(ctx, "canTakeOrders")) return { ok: false, error: NO_TAKE_ORDERS };
  const { orderId, managerPin } = parsed.data;
  const reason = parsed.data.reason ?? null;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: orderId, locationId: ctx.location.id, state: "DRAFT" },
        select: {
          id: true,
          tableId: true,
          orderNumber: true,
          dailyFolio: true,
          serviceType: true,
          table: { select: { name: true } },
          _count: { select: { prepOrders: true } },
          lines: {
            where: { qty: { gt: 0 } },
            select: {
              id: true,
              menuItemId: true,
              qty: true,
              completedQty: true,
              deliveredQty: true,
              comboParentLineId: true,
              productNameSnapshot: true,
              prepLines: { select: { deltaQty: true } },
            },
          },
        },
      });
      if (!order) throw new OrderRuleError("Esta cuenta ya no está abierta");
      const { billCents, paidCents } = await readBillCents(tx, orderId);
      if (paidCents > 0) {
        throw new OrderRuleError(
          `Ya se cobraron ${formatMxn(paidCents)} de esta cuenta. Cóbrala completa y haz una devolución.`,
        );
      }

      if (order.lines.length > 0) {
        if (!reason) throw new OrderRuleError(NEEDS_REASON);
        const sent = order.lines
          .map((line) => ({ line, units: sentUnits(line) }))
          .filter(({ units }) => units > EPSILON);
        const approval = await requireManagerApproval(tx, ctx, {
          allowedAlone: sent.length === 0 || (await loadOrderAllowance(tx, ctx)).canVoidAlone,
          managerPin,
        });
        if (!approval.ok) throw new OrderRuleError(approval.error);
        if (sent.length > 0) await tellKitchens(tx, ctx, order, sent, reason);
        await recordOrderAdjustment(tx, ctx, {
          orderId,
          kind: "ACCOUNT_VOID",
          amountCents: billCents,
          wasCooked: order.lines.some((line) => Number(line.completedQty) > 0),
          reason,
          approvedByEmployeeId: approval.approvedByEmployeeId,
        });
      }

      await tx.posOrder.update({ where: { id: orderId }, data: { state: "CANCELLED" } });
      await tx.posOrderLine.updateMany({
        where: { orderId },
        data: { kdsItemStatus: "CANCELLED" },
      });
      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "floor",
          eventType: "ORDER_CANCELLED",
          entityId: orderId,
          payloadJson: { orderId, orderNumber: order.orderNumber },
        },
      });
      await writePosAuditLog(tx, ctx, {
        action: "waiter.account_voided",
        entityType: "PosOrder",
        entityId: orderId,
        metadata: { reason },
      });
      return order;
    });

    await recordCookedDishWaste(ctx.tenantCtx, {
      orderId,
      dishes: res.lines.map((line) => ({
        menuItemId: line.menuItemId,
        qty: Math.max(Number(line.completedQty), Number(line.deliveredQty)),
      })),
      notes: `Cuenta cancelada ${res.orderNumber}`,
    });
    revalidateVoidPaths(res.tableId);
    return { ok: true, data: { orderId } };
  } catch (error) {
    if (error instanceof OrderRuleError) return { ok: false, error: error.message };
    return { ok: false, error: "No pudimos cancelar la cuenta" };
  }
}
