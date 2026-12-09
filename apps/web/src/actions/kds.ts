"use server";

import { KdsEventType, withTenantTransaction } from "@dolphin/db";
import type { KdsActionResult } from "@/components/cocina/types";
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
import { loadKdsTicketDto } from "./kds-serializer";

export async function kdsStartPrepAction(
  rawInput: KdsStartPrepInput,
): Promise<KdsActionResult> {
  const parsed = kdsStartPrepSchema.safeParse(rawInput);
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
          kdsStatus: true,
          prepStartedAt: true,
        },
      });
      if (!order) return { error: "Comanda no encontrada" as const };

      const now = new Date();
      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          kdsStatus: order.kdsStatus === "PENDING" ? "IN_PREP" : order.kdsStatus,
          prepStartedAt: order.prepStartedAt ?? now,
        },
      });
      await tx.posOrderLine.updateMany({
        where: { orderId: order.id, kdsItemStatus: "PENDING", qty: { gt: 0 } },
        data: { kdsItemStatus: "IN_PREP" },
      });

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: KdsEventType.STARTED_PREP,
        stationName: parsed.data.stationName ?? null,
        payload: { orderNumber: order.orderNumber },
      });
      await emitKdsRealtime(tx, ctx, ["kds"], "kds.started_prep", order.id, {
        orderId: order.id,
        orderNumber: order.orderNumber,
      });

      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      if (!ticket) return { error: "No pudimos cargar la comanda" as const };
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
      if (!order) return { error: "Comanda no encontrada" as const };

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
        return { error: "Platillo no encontrado en la comanda" as const };

      const totalQty = Math.max(1, Math.round(Number(line.qty)));
      const currentDone = Math.max(0, Math.round(Number(line.completedQty)));
      const rawNext =
        parsed.data.targetCompletedQty !== undefined
          ? parsed.data.targetCompletedQty
          : currentDone >= totalQty
            ? 0
            : currentDone + (parsed.data.incrementBy ?? 1);
      const nextDone = Math.max(0, Math.min(totalQty, Math.floor(rawNext)));
      const nextLineStatus = nextDone >= totalQty ? "READY" : "IN_PREP";

      await tx.posOrderLine.update({
        where: { id: line.id },
        data: {
          completedQty: nextDone,
          kdsItemStatus: nextLineStatus,
        },
      });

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
        stationName: parsed.data.stationName ?? null,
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
      if (!ticket) return { error: "No pudimos cargar la comanda" as const };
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
        select: { id: true, orderNumber: true, allergyAckAt: true },
      });
      if (!order) return { error: "Comanda no encontrada" as const };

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
      if (!ticket) return { error: "No pudimos cargar la comanda" as const };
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
          table: { select: { name: true } },
          lines: {
            where: { comboParentLineId: null, qty: { gt: 0 } },
            select: {
              id: true,
              qty: true,
              kitchenNote: true,
              customerNote: true,
              modifiersSnapshotJson: true,
              menuItem: {
                select: { hasMedicalAllergyWarning: true, allergenTags: true },
              },
            },
          },
        },
      });
      if (!order) return { error: "Comanda no encontrada" as const };

      if (hasEffectiveMedicalAllergy(order) && !order.allergyAckAt) {
        return {
          error:
            "Debes confirmar la alerta médica de alergia antes de marcar el pedido listo." as const,
        };
      }

      const now = new Date();
      for (const line of order.lines) {
        await tx.posOrderLine.update({
          where: { id: line.id },
          data: { completedQty: line.qty, kdsItemStatus: "READY" },
        });
      }

      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          kdsStatus: "READY",
          prepStartedAt: order.prepStartedAt ?? now,
          readyAt: now,
        },
      });

      await appendKdsEvent(tx, ctx, {
        orderId: order.id,
        eventType: KdsEventType.BUMPED_READY,
        stationName: parsed.data.stationName ?? null,
        payload: {
          orderNumber: order.orderNumber,
          ticketCode: order.ticketCode,
          tableName: order.table?.name ?? null,
        },
      });

      await emitKdsRealtime(
        tx,
        ctx,
        ["kds", "waiter"],
        "kds.order_ready",
        order.id,
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          ticketCode: order.ticketCode,
          tableName: order.table?.name ?? null,
          readyAt: now.toISOString(),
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
    return { ok: false, error: "No pudimos marcar la comanda como lista" };
  }
}
