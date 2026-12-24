"use server";

import { revalidatePath } from "next/cache";
import { createId, withTenantTransaction } from "@dolphin/db";
import type { PosOrderDetailDto } from "@/components/pos/types";
import type { WaiterActionResult } from "@/components/meseros/types";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  evaluateWaiterPermission,
  voidWaiterOrderAccountSchema,
  voidWaiterOrderLineSchema,
  type VoidWaiterOrderAccountInput,
  type VoidWaiterOrderLineInput,
} from "@/schemas/waiter";
import { hasEffectivePosPermission, writePosAuditLog } from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { recalculateOrderTotals } from "./pos-pricing-engine";
import { enqueueKitchenDeltaPrintJob } from "./pos-printing-helpers";

function revalidateVoidPaths(tableId?: string | null): void {
  revalidatePath("/meseros");
  revalidatePath("/cocina");
  revalidatePath("/app/mesas");
  revalidatePath("/app/pedidos");
  revalidatePath("/pos");
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

export async function voidWaiterOrderLineAction(
  rawInput: VoidWaiterOrderLineInput,
): Promise<WaiterActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = voidWaiterOrderLineSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }

  const ctx = await requireTenantContext();
  const perms = {
    canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
    canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
  };

  const baseGuard = evaluateWaiterPermission(perms, "CANCEL_UNSENT_LINE");
  if (!baseGuard.allowed) {
    return { ok: false, error: baseGuard.reason ?? "Sin permisos para modificar líneas" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: { table: { select: { name: true } }, prepOrders: { select: { id: true } } },
      });
      if (!order) return { ok: false as const, error: "Orden abierta no encontrada" };

      const line = await tx.posOrderLine.findFirst({
        where: { id: parsed.data.lineId, orderId: order.id },
        include: { prepLines: { select: { deltaQty: true } } },
      });
      if (!line) return { ok: false as const, error: "Línea no encontrada en la orden" };

      const sentQty = line.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0);
      if (sentQty > 0.0001) {
        const voidGuard = evaluateWaiterPermission(perms, "VOID_SENT_ITEM");
        if (!voidGuard.allowed) {
          return {
            ok: false as const,
            error:
              voidGuard.reason ??
              "Solo un cajero o gerente puede cancelar platillos ya enviados a cocina.",
          };
        }

        await tx.posOrderLine.update({
          where: { id: line.id },
          data: { qty: 0, kdsItemStatus: "CANCELLED" },
        });
        await tx.posOrderLine.updateMany({
          where: { comboParentLineId: line.id },
          data: { qty: 0, kdsItemStatus: "CANCELLED" },
        });

        const prepPrinter = await tx.kitchenPrinter.findFirst({
          where: { locationId: ctx.location.id, useType: "PREPARATION", isActive: true },
          orderBy: { createdAt: "asc" },
        });
        const prepOrder = await tx.prepOrder.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            orderId: order.id,
            uuid: createId(),
            stationName: prepPrinter?.name ?? "Cocina",
            sentByEmployeeId: ctx.operator?.employeeId ?? null,
          },
        });
        await tx.prepLine.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            prepOrderId: prepOrder.id,
            orderLineId: line.id,
            uuid: createId(),
            productNameSnapshot: line.productNameSnapshot,
            deltaQty: -sentQty,
            note: parsed.data.reason ?? "Cancelado por gerente/caja",
            isCancellation: true,
          },
        });
        await enqueueKitchenDeltaPrintJob(tx, ctx, {
          orderId: order.id,
          dailyFolio: order.dailyFolio,
          serviceType: order.serviceType,
          tableName: order.table?.name ?? null,
          courseName: null,
          roundNumber: order.prepOrders.length + 1,
          allergyAlerts: [],
          orderKitchenNote: null,
          stationName: prepPrinter?.name ?? "Cocina",
          printerId: prepPrinter?.id ?? null,
          paperSize: prepPrinter?.paperSize,
          ticketKind: "CANCELLATION",
          items: [
            {
              quantity: sentQty,
              name: line.productNameSnapshot,
              action: "CANCEL",
              notes: parsed.data.reason ?? null,
            },
          ],
        });
      } else {
        await tx.posOrderLine.delete({ where: { id: line.id } });
      }

      await recalculateOrderTotals(tx, ctx, order.id);
      await writePosAuditLog(tx, ctx, {
        action: sentQty > 0.0001 ? "waiter.sent_line_voided" : "waiter.unsent_line_removed",
        entityType: "PosOrderLine",
        entityId: line.id,
        metadata: { orderId: order.id, sentQty, reason: parsed.data.reason ?? null },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { ok: false as const, error: "No pudimos cargar la orden" };
      return { ok: true as const, order: dto };
    });

    if (!res.ok) return { ok: false, error: res.error };
    revalidateVoidPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos cancelar el platillo" };
  }
}

export async function voidWaiterOrderAccountAction(
  rawInput: VoidWaiterOrderAccountInput,
): Promise<WaiterActionResult<{ orderId: string }>> {
  const parsed = voidWaiterOrderAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }

  const ctx = await requireTenantContext();
  const guard = evaluateWaiterPermission(
    {
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    "VOID_ORDER",
  );
  if (!guard.allowed) {
    return {
      ok: false,
      error: guard.reason ?? "Solo un cajero o gerente puede anular una cuenta",
    };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        select: { id: true, tableId: true, orderNumber: true },
      });
      if (!order) return { error: "Orden borrador no encontrada" as const };

      await tx.posOrder.update({ where: { id: order.id }, data: { state: "CANCELLED" } });
      await tx.posOrderLine.updateMany({
        where: { orderId: order.id },
        data: { kdsItemStatus: "CANCELLED" },
      });
      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "floor",
          eventType: "ORDER_CANCELLED",
          entityId: order.id,
          payloadJson: { orderId: order.id, orderNumber: order.orderNumber },
        },
      });
      await writePosAuditLog(tx, ctx, {
        action: "waiter.account_voided",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: { reason: parsed.data.reason },
      });
      return { orderId: order.id, tableId: order.tableId };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateVoidPaths(res.tableId);
    return { ok: true, data: { orderId: res.orderId } };
  } catch {
    return { ok: false, error: "No pudimos anular la cuenta" };
  }
}
