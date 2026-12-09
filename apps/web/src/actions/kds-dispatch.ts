"use server";

import { KdsEventType, withTenantTransaction } from "@dolphin/db";
import type { KdsActionResult } from "@/components/cocina/types";
import { requireTenantContext } from "@/lib/session";
import {
  kdsDismissMessageSchema,
  kdsMarkDeliveredSchema,
  kdsPingWaiterSchema,
  kdsRecallOrderSchema,
  type KdsDismissMessageInput,
  type KdsMarkDeliveredInput,
  type KdsPingWaiterInput,
  type KdsRecallOrderInput,
} from "@/schemas/kds";
import {
  appendKdsEvent,
  checkKdsPermission,
  emitKdsRealtime,
  revalidateKdsPaths,
} from "./kds-helpers";
import { loadKdsTicketDto } from "./kds-serializer";

export async function kdsPingWaiterAction(
  rawInput: KdsPingWaiterInput,
): Promise<KdsActionResult> {
  const parsed = kdsPingWaiterSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Orden inválida",
    };
  }

  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: {
          id: parsed.data.orderId,
          locationId: ctx.location.id,
          state: { not: "CANCELLED" },
        },
        select: {
          id: true,
          orderNumber: true,
          ticketCode: true,
          table: { select: { name: true } },
        },
      });
      if (!order) return { error: "Comanda no encontrada" as const };

      const notice =
        parsed.data.message ??
        `Cocina solicita al mesero${order.table?.name ? ` (${order.table.name})` : ""}`;

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: KdsEventType.PING_WAITER,
        stationName: parsed.data.stationName ?? null,
        payload: { message: notice },
      });

      await emitKdsRealtime(
        tx,
        ctx,
        ["waiter", "kds"],
        "waiter.ping",
        order.id,
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          ticketCode: order.ticketCode,
          tableName: order.table?.name ?? null,
          message: notice,
        },
      );

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar la comanda" as const };
      return { ticket };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos llamar al mesero" };
  }
}

export async function kdsRecallOrderAction(
  rawInput: KdsRecallOrderInput,
): Promise<KdsActionResult> {
  const parsed = kdsRecallOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Orden inválida",
    };
  }

  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: {
          id: parsed.data.orderId,
          locationId: ctx.location.id,
          state: { not: "CANCELLED" },
        },
        select: { id: true, orderNumber: true, ticketCode: true },
      });
      if (!order) return { error: "Comanda no encontrada" as const };

      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          kdsStatus: "IN_PREP",
          readyAt: null,
          deliveredAt: null,
          claimedByEmployeeId: null,
          claimedAt: null,
        },
      });
      await tx.posOrderLine.updateMany({
        where: { orderId: order.id, qty: { gt: 0 } },
        data: { completedQty: 0, kdsItemStatus: "IN_PREP" },
      });

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: KdsEventType.RECALLED,
        payload: {
          reason: parsed.data.reason ?? "Recuperada a preparación en cocina",
        },
      });
      await emitKdsRealtime(
        tx,
        ctx,
        ["kds", "waiter"],
        "kds.recalled",
        order.id,
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          ticketCode: order.ticketCode,
          reason: parsed.data.reason ?? null,
        },
      );

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar la comanda" as const };
      return { ticket };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos recuperar la comanda" };
  }
}

export async function kdsMarkDeliveredAction(
  rawInput: KdsMarkDeliveredInput,
): Promise<KdsActionResult> {
  const parsed = kdsMarkDeliveredSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Orden inválida",
    };
  }

  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: {
          id: parsed.data.orderId,
          locationId: ctx.location.id,
          state: { not: "CANCELLED" },
        },
        include: {
          lines: {
            where: { comboParentLineId: null, qty: { gt: 0 } },
            select: { id: true, qty: true },
          },
        },
      });
      if (!order) return { error: "Comanda no encontrada" as const };

      const now = new Date();
      for (const line of order.lines) {
        await tx.posOrderLine.update({
          where: { id: line.id },
          data: { completedQty: line.qty, kdsItemStatus: "DELIVERED" },
        });
      }

      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          kdsStatus: "DELIVERED",
          readyAt: order.readyAt ?? now,
          deliveredAt: now,
        },
      });

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: KdsEventType.DELIVERED,
        stationName: parsed.data.stationName ?? null,
        payload: { orderNumber: order.orderNumber },
      });
      await emitKdsRealtime(
        tx,
        ctx,
        ["kds", "waiter"],
        "kds.delivered",
        order.id,
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          deliveredAt: now.toISOString(),
        },
      );

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar la comanda" as const };
      return { ticket };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos marcar la comanda como entregada" };
  }
}

export async function kdsDismissMessageAction(
  rawInput: KdsDismissMessageInput,
): Promise<KdsActionResult<{ messageId: string }>> {
  const parsed = kdsDismissMessageSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Mensaje inválido",
    };
  }

  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.kitchenMessage.findFirst({
        where: { id: parsed.data.messageId, locationId: ctx.location.id },
        select: { id: true, orderId: true },
      });
      if (!existing) return { error: "Aviso no encontrado" as const };

      await tx.kitchenMessage.update({
        where: { id: existing.id },
        data: {
          status: "DISMISSED",
          dismissedByEmployeeId: ctx.operator?.employeeId ?? null,
          dismissedAt: new Date(),
        },
      });

      await emitKdsRealtime(
        tx,
        ctx,
        ["kds", "waiter"],
        "kitchen_message.dismissed",
        existing.id,
        {
          messageId: existing.id,
          orderId: existing.orderId,
        },
      );

      return { messageId: existing.id };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateKdsPaths();
    return { ok: true, data: { messageId: res.messageId } };
  } catch {
    return { ok: false, error: "No pudimos descartar el aviso de piso" };
  }
}
