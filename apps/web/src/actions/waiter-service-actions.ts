"use server";

import { revalidatePath } from "next/cache";
import { createId, withTenantTransaction } from "@dolphin/db";
import type { PosOrderDetailDto } from "@/components/pos/types";
import type {
  WaiterActionResult,
  WaiterKitchenMessageDto,
} from "@/components/meseros/types";
import { dishEventAuthor } from "@/lib/dish-events";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  claimReadyOrderSchema,
  evaluateWaiterPermission,
  requestWaiterBillSchema,
  sendKitchenMessageSchema,
  type ClaimReadyOrderInput,
  type RequestWaiterBillInput,
  type SendKitchenMessageInput,
} from "@/schemas/waiter";
import { deliverReadyLines } from "./kds-lines";
import {
  hasEffectivePosPermission,
  resolveTerminalAndSession,
  writePosAuditLog,
} from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { enqueueOrderReceiptPrintJob } from "./pos-printing-helpers";

function revalidateWaiterServicePaths(tableId?: string | null): void {
  revalidatePath("/meseros");
  revalidatePath("/cocina");
  revalidatePath("/app/mesas");
  revalidatePath("/app/pedidos");
  revalidatePath("/pos");
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

export async function claimReadyOrderAction(
  rawInput: ClaimReadyOrderInput,
): Promise<WaiterActionResult<{ orderId: string; deliveredAtIso: string }>> {
  const parsed = claimReadyOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pedido inválido" };
  }

  const ctx = await requireTenantContext();
  const guard = evaluateWaiterPermission(
    {
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    "CLAIM_READY",
  );
  if (!guard.allowed) {
    return { ok: false, error: guard.reason ?? "Sin permisos para recoger platillos" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id },
        include: { table: { select: { name: true } } },
      });
      if (!order) {
        return { error: "Pedido no encontrado en esta sucursal" as const };
      }
      if (order.kdsStatus === "DELIVERED") {
        return { error: "Este pedido ya fue recogido y entregado" as const };
      }
      if (order.kdsStatus !== "READY") {
        return { error: "Este pedido aún no está listo en cocina" as const };
      }

      const now = new Date();
      const actorEmployeeId = ctx.operator?.employeeId ?? null;
      const actorName = ctx.operator?.fullName ?? ctx.user.name;

      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          claimedByEmployeeId: actorEmployeeId,
          claimedAt: order.claimedAt ?? now,
          deliveredAt: now,
          kdsStatus: "DELIVERED",
        },
      });

      await deliverReadyLines(
        tx,
        { author: dishEventAuthor(ctx), doneByEmployeeId: actorEmployeeId },
        order.id,
      );

      await tx.orderKdsEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          orderId: order.id,
          eventType: "WAITER_CLAIMED",
          actorEmployeeId,
          actorUserId: ctx.actorUserId,
          payloadJson: {
            waiterName: actorName,
            tableName: order.table?.name ?? null,
          },
        },
      });

      await tx.orderKdsEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          orderId: order.id,
          eventType: "DELIVERED",
          actorEmployeeId,
          actorUserId: ctx.actorUserId,
          payloadJson: {
            waiterName: actorName,
            tableName: order.table?.name ?? null,
          },
        },
      });

      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "kds",
          eventType: "ORDER_DELIVERED",
          entityId: order.id,
          payloadJson: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            tableId: order.tableId,
            tableName: order.table?.name ?? null,
            claimedByEmployeeId: actorEmployeeId,
            claimedByName: actorName,
            deliveredAtIso: now.toISOString(),
          },
        },
      });

      await writePosAuditLog(tx, ctx, {
        action: "waiter.ready_order_delivered",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: { actorEmployeeId, actorName, tableName: order.table?.name ?? null },
      });

      return {
        orderId: order.id,
        tableId: order.tableId,
        deliveredAtIso: now.toISOString(),
      };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidateWaiterServicePaths(res.tableId);
    return {
      ok: true,
      data: { orderId: res.orderId, deliveredAtIso: res.deliveredAtIso },
    };
  } catch {
    return { ok: false, error: "No pudimos registrar la entrega del pedido" };
  }
}

export async function requestWaiterBillAction(
  rawInput: RequestWaiterBillInput,
): Promise<WaiterActionResult<{ order: PosOrderDetailDto; receiptText: string }>> {
  const parsed = requestWaiterBillSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pedido inválido" };
  }

  const ctx = await requireTenantContext();
  const guard = evaluateWaiterPermission(
    {
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    "REQUEST_PRE_BILL",
  );
  if (!guard.allowed) {
    return { ok: false, error: guard.reason ?? "Sin permisos para solicitar cuenta" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        select: { id: true, totalCents: true, tableId: true },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };
      if (order.totalCents <= 0) {
        return { error: "Agrega al menos un platillo antes de solicitar la cuenta" as const };
      }

      const { terminal } = await resolveTerminalAndSession(tx, ctx);
      await tx.posOrder.update({
        where: { id: order.id },
        data: { billRequested: true },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido" as const };

      const { text: receiptText } = await enqueueOrderReceiptPrintJob(tx, ctx, dto, "PRE_BILL", {
        tipPresetBps: terminal?.tipPresetBps,
      });

      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "pos",
          eventType: "PRE_BILL_REQUESTED",
          entityId: order.id,
          payloadJson: {
            orderId: order.id,
            tableId: order.tableId,
            tableName: dto.tableName,
            totalCents: dto.totalCents,
          },
        },
      });

      await writePosAuditLog(tx, ctx, {
        action: "waiter.pre_bill_requested",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: { totalCents: dto.totalCents },
      });

      const refreshed = await loadOrderDetailDto(tx, ctx, order.id);
      return { order: refreshed ?? dto, receiptText };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateWaiterServicePaths(res.order.tableId);
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos solicitar la cuenta" };
  }
}

export async function sendKitchenMessageAction(
  rawInput: SendKitchenMessageInput,
): Promise<WaiterActionResult<{ message: WaiterKitchenMessageDto }>> {
  const parsed = sendKitchenMessageSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Aviso inválido" };
  }

  const ctx = await requireTenantContext();
  const guard = evaluateWaiterPermission(
    {
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    "SEND_KITCHEN_MESSAGE",
  );
  if (!guard.allowed) {
    return { ok: false, error: guard.reason ?? "Sin permisos para enviar avisos a cocina" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      let resolvedTableName = parsed.data.tableName?.trim() || null;
      if (parsed.data.orderId) {
        const ord = await tx.posOrder.findFirst({
          where: { id: parsed.data.orderId, locationId: ctx.location.id },
          include: { table: { select: { name: true } } },
        });
        if (!ord) return { error: "Pedido no encontrado en esta sucursal" as const };
        if (!resolvedTableName) {
          resolvedTableName = ord.table?.name ?? null;
        }
      }

      const sentByName = ctx.operator?.fullName ?? ctx.user.name;
      const created = await tx.kitchenMessage.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          orderId: parsed.data.orderId ?? null,
          tableName: resolvedTableName,
          message: parsed.data.message,
          status: "ACTIVE",
          sentByEmployeeId: ctx.operator?.employeeId ?? null,
          sentByName,
        },
      });

      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "kds",
          eventType: "KITCHEN_MESSAGE_CREATED",
          entityId: created.id,
          payloadJson: {
            messageId: created.id,
            orderId: created.orderId,
            tableName: created.tableName,
            message: created.message,
            sentByName: created.sentByName,
          },
        },
      });

      await writePosAuditLog(tx, ctx, {
        action: "waiter.kitchen_message_sent",
        entityType: "KitchenMessage",
        entityId: created.id,
        metadata: { tableName: created.tableName, message: created.message },
      });

      const dto: WaiterKitchenMessageDto = {
        id: created.id,
        orderId: created.orderId,
        tableName: created.tableName,
        message: created.message,
        status: created.status,
        sentByName: created.sentByName,
        createdAtIso: created.createdAt.toISOString(),
        dismissedAtIso: null,
      };
      return { message: dto };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidateWaiterServicePaths();
    return { ok: true, data: { message: res.message } };
  } catch {
    return { ok: false, error: "No pudimos enviar el aviso a cocina" };
  }
}
