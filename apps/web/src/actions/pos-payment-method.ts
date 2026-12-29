"use server";

import { revalidatePath } from "next/cache";
import { withTenantTransaction } from "@dolphin/db";
import type { PosActionResult } from "@/components/pos/types";
import { loadOrderAllowance, requireManagerApproval } from "@/lib/manager-approval";
import { OrderRuleError, recordOrderAdjustment } from "@/lib/order-adjustments";
import { lockOpenShifts, lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  changePaymentMethodSchema,
  type ChangePaymentMethodInput,
} from "@/schemas/order-adjustments";
import { hasEffectivePosPermission } from "./pos-engine";

/**
 * Corrects a charge registered with the wrong way of paying. Only while its shift is open: once
 * the cash was counted, changing it would make a finished closing lie.
 */
export async function changePaymentMethodAction(
  rawInput: ChangePaymentMethodInput,
): Promise<PosActionResult<{ orderId: string }>> {
  const parsed = changePaymentMethodSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const ctx = await requireTenantContext();
  if (!hasEffectivePosPermission(ctx, "canSettlePayments")) {
    return { ok: false, error: "Tu puesto no permite cambiar cobros" };
  }
  const { paymentId, paymentMethodId, reason, managerPin } = parsed.data;

  try {
    const orderId = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOpenShifts(tx, ctx.location.id);
      const known = await tx.orderPayment.findFirst({
        where: { id: paymentId, locationId: ctx.location.id },
        select: { orderId: true },
      });
      if (!known) throw new OrderRuleError("No encontramos ese pago");
      await lockOrder(tx, known.orderId);
      const payment = await tx.orderPayment.findFirstOrThrow({
        where: { id: paymentId },
        include: {
          paymentMethod: { select: { name: true, bucket: true } },
          session: { select: { id: true, state: true } },
          order: { select: { isRefund: true } },
        },
      });
      if (payment.status !== "DONE" || payment.isChange || payment.order.isRefund) {
        throw new OrderRuleError("Este pago no se puede cambiar");
      }
      if (payment.session?.state !== "OPENED") {
        throw new OrderRuleError("Esa caja ya se cerró, así que el corte ya no cambia");
      }
      const method = await tx.paymentMethodConfig.findFirst({
        where: { id: paymentMethodId, locationId: ctx.location.id, isActive: true },
        select: { id: true, name: true, bucket: true },
      });
      if (!method) throw new OrderRuleError("Esa forma de pago no está activa");
      if (method.id === payment.paymentMethodId) {
        throw new OrderRuleError("Ya está con esa forma de pago");
      }

      const { canVoidAlone } = await loadOrderAllowance(tx, ctx);
      const approval = await requireManagerApproval(tx, ctx, {
        allowedAlone: canVoidAlone,
        managerPin,
      });
      if (!approval.ok) throw new OrderRuleError(approval.error);

      await tx.orderPayment.update({
        where: { id: payment.id },
        data: { paymentMethodId: method.id },
      });
      const cashOf = (bucket: string) => (bucket === "CASH" ? payment.amountCents : 0);
      const cashDelta = cashOf(method.bucket) - cashOf(payment.paymentMethod.bucket);
      if (cashDelta !== 0) {
        await tx.posSession.update({
          where: { id: payment.session.id },
          data: { expectedCashCents: { increment: cashDelta } },
        });
      }
      await recordOrderAdjustment(tx, ctx, {
        orderId: payment.orderId,
        kind: "PAYMENT_METHOD",
        description: `De ${payment.paymentMethod.name} a ${method.name}`,
        amountCents: payment.amountCents,
        reason,
        approvedByEmployeeId: approval.approvedByEmployeeId,
      });
      return payment.orderId;
    });

    for (const path of ["/app/pedidos", "/app/caja"]) revalidatePath(path);
    return { ok: true, data: { orderId } };
  } catch (error) {
    if (error instanceof OrderRuleError) return { ok: false, error: error.message };
    return { ok: false, error: "No pudimos cambiar la forma de pago" };
  }
}
