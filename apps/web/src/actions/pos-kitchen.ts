"use server";

import { revalidatePath } from "next/cache";
import { kitchenAllergyAlerts } from "@/lib/allergy-note";
import { PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { dispatchToKitchens, kitchenScopeFromSession } from "@/lib/kitchen-dispatch";
import { requireTenantContext } from "@/lib/session";
import {
  computeKitchenLineDeltas,
  sendKitchenDeltaSchema,
  type SendKitchenDeltaInput,
} from "@/schemas/pos";
import { assertEffectivePosPermission, writePosAuditLog } from "./pos-engine";
import {
  formatModifiersText,
  loadOrderDetailDto,
  parseModifiersJson,
} from "./pos-order-serializer";

export async function sendKitchenDeltaAction(
  rawInput: SendKitchenDeltaInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto; sentDeltaCount: number }>> {
  const parsed = sendKitchenDeltaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pedido inválido" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para enviar pedidos a cocina" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: {
          table: { select: { name: true } },
          prepOrders: { select: { id: true } },
          lines: {
            orderBy: { createdAt: "asc" },
            include: {
              prepLines: { select: { deltaQty: true } },
            },
          },
        },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const sentMap = new Map<string, number>();
      const modsTextByLineId = new Map<string, string | null>();
      const allergyAlerts = kitchenAllergyAlerts(
        order,
        order.lines.flatMap((l) => [l.kitchenNote, l.customerNote]),
      );

      for (const line of order.lines) {
        sentMap.set(
          line.id,
          line.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0),
        );
        modsTextByLineId.set(
          line.id,
          formatModifiersText(parseModifiersJson(line.modifiersSnapshotJson)),
        );
      }

      const activeLines = order.lines.filter((l) => !l.comboParentLineId);
      const deltaRes = computeKitchenLineDeltas(
        activeLines.map((l) => ({
          id: l.id,
          productNameSnapshot: l.productNameSnapshot,
          qty: Number(l.qty),
          modifiersText: modsTextByLineId.get(l.id) ?? null,
          kitchenNote: l.kitchenNote,
        })),
        sentMap,
      );

      if (!deltaRes.hasDeltas) {
        return { error: "No hay cambios pendientes por enviar a cocina" as const };
      }

      const baseRound = order.prepOrders.length + 1;
      await dispatchToKitchens(tx, kitchenScopeFromSession(ctx), {
        orderId: order.id,
        dailyFolio: order.dailyFolio,
        serviceType: order.serviceType,
        tableName: order.table?.name ?? null,
        lines: deltaRes.deltas.map((d) => ({
          orderLineId: d.orderLineId,
          name: d.productNameSnapshot,
          deltaQty: d.deltaQty,
          modifiersText: d.modifiersText,
          note: d.note,
        })),
        ticketKind: order.prepOrders.length === 0 ? "PREP" : "DELTA",
        roundNumber: baseRound,
        allergyAlerts,
        orderKitchenNote: order.kitchenNote,
      });

      await tx.posOrderLine.updateMany({
        where: { orderId: order.id, kdsItemStatus: "PENDING", qty: { gt: 0 } },
        data: { kdsItemStatus: "IN_PREP" },
      });

      await tx.posOrder.update({
        where: { id: order.id },
        data: { kdsStatus: "IN_PREP" },
      });

      await writePosAuditLog(tx, ctx, {
        action: "order.kitchen_delta_sent",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: { deltaCount: deltaRes.deltas.length, round: baseRound },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido" as const };
      return { order: dto, sentDeltaCount: deltaRes.deltas.length };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidatePath("/app/mesas");
    revalidatePath("/app/pedidos");
    revalidatePath("/pos");
    if (res.order.tableId) revalidatePath(`/app/mesas/${res.order.tableId}`);
    return {
      ok: true,
      data: { order: res.order, sentDeltaCount: res.sentDeltaCount },
    };
  } catch {
    return { ok: false, error: "No pudimos enviar el pedido a cocina" };
  }
}
