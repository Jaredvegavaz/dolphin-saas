"use server";

import { KdsEventType, withTenantTransaction } from "@dolphin/db";
import type { KdsActionResult } from "@/components/cocina/types";
import { lockOrder } from "@/lib/order-locks";
import { announceReadyOrder } from "@/lib/ready-alerts/send-ready-alert";
import { requireTenantContext } from "@/lib/session";
import {
  kdsAckAllergySchema,
  kdsBumpReadySchema,
  kdsStartPrepSchema,
  kdsUpdateItemProgressSchema,
  type KdsAckAllergyInput,
  type KdsBumpReadyInput,
  type KdsStartPrepInput,
  type KdsUpdateItemProgressInput,
} from "@/schemas/kds";
import {
  appendKdsEvent,
  checkKdsPermission,
  emitKdsRealtime,
  hasEffectiveMedicalAllergy,
  revalidateKdsPaths,
} from "./kds-helpers";
import {
  finishKitchenLines,
  kitchenActor,
  setKitchenLineProgress,
  startKitchenLines,
} from "./kds-lines";
import { findDishesHeldByOthers } from "./kds-taken-dishes";
import { loadKdsTicketDto } from "./kds-serializer";

export async function kdsStartPrepAction(
  rawInput: KdsStartPrepInput,
): Promise<KdsActionResult> {
  const parsed = kdsStartPrepSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pedido inválido",
    };
  }

  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: {
          id: parsed.data.orderId,
          locationId: ctx.location.id,
          state: { not: "CANCELLED" },
        },
        select: {
          id: true,
          orderNumber: true,
          kdsStatus: true,
          prepStartedAt: true,
        },
      });
      if (!order) return { error: "Pedido no encontrado" as const };

      const now = new Date();
      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          kdsStatus: order.kdsStatus === "PENDING" ? "IN_PREP" : order.kdsStatus,
          prepStartedAt: order.prepStartedAt ?? now,
        },
      });
      const actor = await kitchenActor(tx, ctx, parsed.data);
      await startKitchenLines(tx, actor, order.id, parsed.data.lineIds);

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: KdsEventType.STARTED_PREP,
        stationId: parsed.data.stationId,
        payload: { orderNumber: order.orderNumber },
      });
      await emitKdsRealtime(tx, ctx, ["kds"], "kds.started_prep", order.id, {
        orderId: order.id,
        orderNumber: order.orderNumber,
      });

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar el pedido" as const };
      return { ticket };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos iniciar la preparación" };
  }
}

export async function kdsUpdateItemProgressAction(
  rawInput: KdsUpdateItemProgressInput,
): Promise<KdsActionResult> {
  const parsed = kdsUpdateItemProgressSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: {
          id: parsed.data.orderId,
          locationId: ctx.location.id,
          state: { not: "CANCELLED" },
        },
        select: {
          id: true,
          orderNumber: true,
          kdsStatus: true,
          prepStartedAt: true,
        },
      });
      if (!order) return { error: "Pedido no encontrado" as const };

      const line = await tx.posOrderLine.findFirst({
        where: { id: parsed.data.orderLineId, orderId: order.id },
        select: {
          id: true,
          productNameSnapshot: true,
          qty: true,
          completedQty: true,
        },
      });
      if (!line)
        return { error: "Platillo no encontrado en el pedido" as const };

      const { heldBy } = await findDishesHeldByOthers(tx, ctx, order.id, parsed.data.stationId, [
        line.id,
      ]);
      if (heldBy) return { error: `Lo tiene ${heldBy}. Pásatelo primero.` as const };

      const totalQty = Math.max(1, Math.round(Number(line.qty)));
      const currentDone = Math.max(0, Math.round(Number(line.completedQty)));
      const rawNext =
        parsed.data.targetCompletedQty !== undefined
          ? parsed.data.targetCompletedQty
          : currentDone >= totalQty
            ? 0
            : currentDone + (parsed.data.incrementBy ?? 1);
      const nextDone = Math.max(0, Math.min(totalQty, Math.floor(rawNext)));

      await setKitchenLineProgress(
        tx,
        await kitchenActor(tx, ctx, parsed.data),
        order.id,
        { id: line.id, completedQty: currentDone },
        nextDone,
        nextDone >= totalQty,
      );

      if (order.kdsStatus === "PENDING") {
        await tx.posOrder.update({
          where: { id: order.id },
          data: {
            kdsStatus: "IN_PREP",
            prepStartedAt: order.prepStartedAt ?? new Date(),
          },
        });
      }

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        orderLineId: line.id,
        eventType: KdsEventType.ITEM_PROGRESS,
        stationId: parsed.data.stationId,
        payload: {
          productName: line.productNameSnapshot,
          completedQty: nextDone,
          qty: totalQty,
        },
      });
      await emitKdsRealtime(tx, ctx, ["kds"], "kds.item_progress", order.id, {
        orderId: order.id,
        orderLineId: line.id,
        completedQty: nextDone,
        qty: totalQty,
      });

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar el pedido" as const };
      return { ticket };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos actualizar el avance del platillo" };
  }
}

export async function kdsAckAllergyAction(
  rawInput: KdsAckAllergyInput,
): Promise<KdsActionResult> {
  const parsed = kdsAckAllergySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pedido inválido",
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
        select: { id: true, orderNumber: true, allergyAckAt: true },
      });
      if (!order) return { error: "Pedido no encontrado" as const };

      const now = new Date();
      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          hasAllergy: true,
          allergyAckAt: order.allergyAckAt ?? now,
          allergyAckByEmployeeId: ctx.operator?.employeeId ?? null,
        },
      });

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: KdsEventType.ALLERGY_ACK,
        payload: {
          orderNumber: order.orderNumber,
          note: parsed.data.note ?? "Alergia médica confirmada por cocina",
        },
      });
      await emitKdsRealtime(tx, ctx, ["kds"], "kds.allergy_ack", order.id, {
        orderId: order.id,
        allergyAckAt: now.toISOString(),
      });

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar el pedido" as const };
      return { ticket };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos confirmar la alerta de alergia" };
  }
}

export async function kdsBumpReadyAction(
  rawInput: KdsBumpReadyInput,
): Promise<KdsActionResult> {
  const parsed = kdsBumpReadySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pedido inválido",
    };
  }

  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: {
          id: parsed.data.orderId,
          locationId: ctx.location.id,
          state: { not: "CANCELLED" },
        },
        include: {
          table: { select: { name: true } },
          lines: {
            where: { qty: { gt: 0 } },
            select: {
              qty: true,
              kitchenNote: true,
              customerNote: true,
              modifiersSnapshotJson: true,
            },
          },
        },
      });
      if (!order) return { error: "Pedido no encontrado" as const };

      if (hasEffectiveMedicalAllergy(order) && !order.allergyAckAt) {
        return {
          error:
            "Debes confirmar la alerta médica de alergia antes de marcar el pedido listo." as const,
        };
      }

      // A late or repeated tap must not announce again an order that already left the kitchen.
      if (order.kdsStatus === "READY" || order.kdsStatus === "DELIVERED") {
        const unchanged = await loadKdsTicketDto(tx, ctx, order.id);
        if (!unchanged) return { error: "No pudimos cargar el pedido" as const };
        return { ticket: unchanged };
      }

      const held = await findDishesHeldByOthers(
        tx,
        ctx,
        order.id,
        parsed.data.stationId,
        parsed.data.lineIds,
      );
      if (held.heldBy && held.freeLineIds.length === 0) {
        return { error: `Lo tiene ${held.heldBy}. Pásatelo primero.` as const };
      }

      const now = new Date();
      // With several kitchens, each one finishes its own dishes; the last one closes the order.
      const isOrderDone = await finishKitchenLines(
        tx,
        await kitchenActor(tx, ctx, parsed.data),
        order.id,
        "READY",
        held.heldBy ? held.freeLineIds : parsed.data.lineIds,
      );

      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          kdsStatus: isOrderDone ? "READY" : "IN_PREP",
          prepStartedAt: order.prepStartedAt ?? now,
          ...(isOrderDone ? { readyAt: now } : {}),
        },
      });

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: isOrderDone ? KdsEventType.BUMPED_READY : KdsEventType.ITEM_PROGRESS,
        stationId: parsed.data.stationId,
        payload: {
          orderNumber: order.orderNumber,
          ticketCode: order.ticketCode,
          tableName: order.table?.name ?? null,
          ...(isOrderDone ? {} : { note: "Terminó su parte; faltan otras cocinas" }),
        },
      });

      await emitKdsRealtime(
        tx,
        ctx,
        // The waiter only hears about it when nothing is missing.
        isOrderDone ? ["kds", "waiter"] : ["kds"],
        isOrderDone ? "kds.order_ready" : "kds.item_progress",
        order.id,
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          ticketCode: order.ticketCode,
          tableName: order.table?.name ?? null,
          ...(isOrderDone ? { readyAt: now.toISOString() } : {}),
        },
      );

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar el pedido" as const };
      return { ticket, isOrderDone };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    if (res.isOrderDone) announceReadyOrder(ctx, parsed.data.orderId);
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos marcar el pedido como listo" };
  }
}
