"use server";

import { revalidatePath } from "next/cache";
import { createId, withTenantTransaction } from "@dolphin/db";
import type { PosOrderDetailDto } from "@/components/pos/types";
import type { WaiterActionResult } from "@/components/meseros/types";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  evaluateWaiterPermission,
  submitWaiterRoundSchema,
  type SubmitWaiterRoundInput,
} from "@/schemas/waiter";
import { hasEffectivePosPermission, writePosAuditLog } from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import {
  dispatchWaiterRoundToKitchen,
  insertWaiterRoundLines,
} from "./waiter-round-helpers";

export async function submitWaiterRoundAction(
  rawInput: SubmitWaiterRoundInput,
): Promise<
  WaiterActionResult<{
    order: PosOrderDetailDto;
    sentDeltaCount: number;
    alreadySynced: boolean;
  }>
> {
  const parsed = submitWaiterRoundSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Ronda inválida" };
  }

  const ctx = await requireTenantContext();
  const guard = evaluateWaiterPermission(
    {
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    "ADD_ROUND",
  );
  if (!guard.allowed) {
    return { ok: false, error: guard.reason ?? "Sin permisos para enviar rondas" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const existingRound = await tx.prepOrder.findFirst({
        where: { uuid: parsed.data.clientRoundUuid, locationId: ctx.location.id },
        include: { lines: { select: { id: true } } },
      });
      if (existingRound) {
        const dto = await loadOrderDetailDto(tx, ctx, existingRound.orderId);
        if (dto) {
          return {
            ok: true as const,
            order: dto,
            sentDeltaCount: existingRound.lines.length,
            alreadySynced: true,
          };
        }
      }

      const now = new Date();
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: {
          table: { select: { name: true } },
          courses: { orderBy: [{ index: "asc" }, { createdAt: "asc" }] },
          prepOrders: { select: { id: true } },
          lines: { select: { id: true, uuid: true } },
        },
      });
      if (!order) return { ok: false as const, error: "Mesa o cuenta abierta no encontrada" };

      const insertRes = await insertWaiterRoundLines(tx, ctx, order, parsed.data, now);
      if (!insertRes.ok) return { ok: false as const, error: insertRes.error };

      const roundNumber = order.prepOrders.length + 1;
      const dispatchRes = await dispatchWaiterRoundToKitchen(tx, ctx, {
        orderId: order.id,
        dailyFolio: order.dailyFolio,
        serviceType: order.serviceType,
        tableName: order.table?.name ?? null,
        roundNumber,
        isInitialRound: order.prepOrders.length === 0,
        clientRoundUuid: parsed.data.clientRoundUuid,
        orderKitchenNote: parsed.data.orderKitchenNote ?? order.kitchenNote,
      });
      if (!dispatchRes.ok) return { ok: false as const, error: dispatchRes.error };

      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "kds",
          eventType: "WAITER_ROUND_SENT",
          entityId: order.id,
          payloadJson: {
            orderId: order.id,
            tableName: order.table?.name ?? null,
            roundNumber,
            itemsCount: dispatchRes.deltaCount,
            hasAllergy: order.hasAllergy || insertRes.detectedAllergy,
          },
        },
      });

      await writePosAuditLog(tx, ctx, {
        action: "waiter.round_sent",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: {
          roundNumber,
          clientRoundUuid: parsed.data.clientRoundUuid,
          deltaCount: dispatchRes.deltaCount,
        },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { ok: false as const, error: "No pudimos cargar la orden actualizada" };
      return {
        ok: true as const,
        order: dto,
        sentDeltaCount: dispatchRes.deltaCount,
        alreadySynced: false,
      };
    });

    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/meseros");
    revalidatePath("/cocina");
    revalidatePath("/app/mesas");
    revalidatePath("/app/pedidos");
    revalidatePath("/pos");
    if (res.order.tableId) revalidatePath(`/app/mesas/${res.order.tableId}`);

    return {
      ok: true,
      data: {
        order: res.order,
        sentDeltaCount: res.sentDeltaCount,
        alreadySynced: res.alreadySynced,
      },
    };
  } catch {
    return { ok: false, error: "No pudimos enviar la ronda a cocina" };
  }
}
