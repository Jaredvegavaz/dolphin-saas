"use server";

import { revalidatePath } from "next/cache";
import { withTenantTransaction } from "@dolphin/db";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { loadOrderAllowance, requireManagerApproval } from "@/lib/manager-approval";
import {
  assertStillCoversPayments,
  OrderRuleError,
  readBillCents,
  recordOrderAdjustment,
} from "@/lib/order-adjustments";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  applyOrderDiscountSchema,
  type ApplyOrderDiscountInput,
} from "@/schemas/order-adjustments";
import { hasEffectivePosPermission } from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { recalculateOrderTotals } from "./pos-pricing-engine";

/** Sets the discount of one dish, or of every dish on the bill. Zero takes it back. */
export async function applyOrderDiscountAction(
  rawInput: ApplyOrderDiscountInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = applyOrderDiscountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Descuento inválido" };
  }
  const ctx = await requireTenantContext();
  if (!hasEffectivePosPermission(ctx, "canTakeOrders")) {
    return { ok: false, error: "Tu puesto no permite cambiar cuentas" };
  }
  const { orderId, lineId, discountBps, managerPin } = parsed.data;
  const reason = parsed.data.reason ?? null;

  try {
    const order = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, orderId);
      const lines = await tx.posOrderLine.findMany({
        where: {
          order: { id: orderId, locationId: ctx.location.id, state: "DRAFT" },
          qty: { gt: 0 },
          ...(lineId ? { OR: [{ id: lineId }, { comboParentLineId: lineId }] } : {}),
        },
        select: { id: true, qty: true, productNameSnapshot: true, discountBps: true },
      });
      if (lines.length === 0) throw new OrderRuleError("No hay nada que descontar en esta cuenta");

      const isLess = lines.every((line) => discountBps <= line.discountBps);
      let approvedByEmployeeId: string | null = null;
      if (!isLess) {
        if (!reason) throw new OrderRuleError("Escribe por qué se da el descuento");
        const { maxDiscountBpsAlone } = await loadOrderAllowance(tx, ctx);
        const approval = await requireManagerApproval(tx, ctx, {
          allowedAlone: discountBps <= maxDiscountBpsAlone,
          managerPin,
        });
        if (!approval.ok) throw new OrderRuleError(approval.error);
        approvedByEmployeeId = approval.approvedByEmployeeId;
      }

      const before = await readBillCents(tx, orderId);
      await tx.posOrderLine.updateMany({
        where: { id: { in: lines.map((line) => line.id) } },
        data: { discountBps },
      });
      await recalculateOrderTotals(tx, ctx, orderId);
      const after = await readBillCents(tx, orderId);
      assertStillCoversPayments(after);

      const dish = lineId ? lines.find((line) => line.id === lineId) : null;
      await recordOrderAdjustment(tx, ctx, {
        orderId,
        kind: "DISCOUNT",
        orderLineId: dish?.id ?? null,
        description: dish ? `${Number(dish.qty)}× ${dish.productNameSnapshot}` : null,
        amountCents: before.billCents - after.billCents,
        discountBps,
        reason,
        approvedByEmployeeId,
      });

      const dto = await loadOrderDetailDto(tx, ctx, orderId);
      if (!dto) throw new OrderRuleError("No pudimos cargar la cuenta");
      return dto;
    });

    for (const path of ["/app/mesas", "/app/pedidos", "/pos"]) revalidatePath(path);
    return { ok: true, data: { order } };
  } catch (error) {
    if (error instanceof OrderRuleError) return { ok: false, error: error.message };
    return { ok: false, error: "No pudimos aplicar el descuento" };
  }
}
