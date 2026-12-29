"use server";

import { revalidatePath } from "next/cache";
import { PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { requireTenantContext } from "@/lib/session";
import { requestPreBillSchema, type RequestPreBillInput } from "@/schemas/pos";
import {
  assertEffectivePosPermission,
  resolveTerminalAndSession,
  writePosAuditLog,
} from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { enqueueOrderReceiptPrintJob } from "./pos-printing-helpers";

export async function requestPreBillAction(
  rawInput: RequestPreBillInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto; receiptText: string }>> {
  const parsed = requestPreBillSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pedido inválido" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para solicitar pre-cuenta" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        select: { id: true, totalCents: true, tableId: true },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };
      if (order.totalCents <= 0) {
        return { error: "Agrega al menos un platillo antes de solicitar pre-cuenta" as const };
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

      await writePosAuditLog(tx, ctx, {
        action: "order.pre_bill_requested",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: { totalCents: order.totalCents },
      });

      const refreshed = await loadOrderDetailDto(tx, ctx, order.id);
      return { order: refreshed ?? dto, receiptText };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidatePath("/app/mesas");
    revalidatePath("/app/pedidos");
    revalidatePath("/pos");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos generar la pre-cuenta" };
  }
}
