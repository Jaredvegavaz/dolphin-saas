"use server";

import { revalidatePath } from "next/cache";
import { createId, PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import { applyOrderCashRounding, calculateCashChange } from "@dolphin/domain";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { runPosSaleBackflush } from "@/lib/inventory/backflush";
import { readBillCents } from "@/lib/order-adjustments";
import { fireCoursesOnPayment } from "@/lib/order-courses";
import { lockOpenShifts, lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  requestPreBillSchema,
  settleOrderSchema,
  type RequestPreBillInput,
  type SettleOrderInput,
} from "@/schemas/pos";
import {
  assertEffectivePosPermission,
  resolveTerminalAndSession,
  writePosAuditLog,
} from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import {
  buildCustomerReceiptTextFromOrder,
  enqueueOrderReceiptPrintJob,
  resolveReceiptRoute,
  type ReceiptRoute,
} from "./pos-printing-helpers";

function revalidateCheckoutPaths(tableId?: string | null): void {
  revalidatePath("/app/mesas");
  revalidatePath("/app/pedidos");
  revalidatePath("/pos");
  revalidatePath("/app/finanzas");
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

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
    revalidateCheckoutPaths(res.order.tableId);
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos generar la pre-cuenta" };
  }
}

export async function settleOrderAction(
  rawInput: SettleOrderInput,
): Promise<
  PosActionResult<{
    order: PosOrderDetailDto;
    settled: boolean;
    receiptText: string | null;
    receiptRoute: ReceiptRoute | null;
  }>
> {
  const parsed = settleOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de cobro inválidos" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canSettlePayments");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para cobrar pedidos" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOpenShifts(tx, ctx.location.id);
      await lockOrder(tx, parsed.data.orderId);

      const paymentUuids = parsed.data.payments.flatMap((p) => p.clientPaymentUuid ?? []);
      if (new Set(paymentUuids).size !== paymentUuids.length) {
        return { error: "El mismo pago viene repetido" as const };
      }
      const registered = paymentUuids.length
        ? await tx.orderPayment.count({
            where: { uuid: { in: paymentUuids }, orderId: parsed.data.orderId },
          })
        : 0;
      if (registered > 0) {
        if (registered < parsed.data.payments.length) {
          return {
            error: "Parte de este cobro ya quedó registrada. Revisa la cuenta antes de continuar" as const,
          };
        }
        const dto = await loadOrderDetailDto(tx, ctx, parsed.data.orderId);
        if (!dto) return { error: "No pudimos cargar el pedido actualizado" as const };
        const settled = dto.state !== "DRAFT";
        // The first answer got lost, and with it the ticket the device was going to print.
        const { route } = await resolveReceiptRoute(tx, ctx.location.id, parsed.data.device);
        return {
          order: dto,
          settled,
          receiptText: settled ? buildCustomerReceiptTextFromOrder(ctx, dto).text : null,
          receiptRoute: settled ? route : null,
          repeated: true,
        };
      }

      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: {
          payments: { where: { status: "DONE", isChange: false } },
        },
      });
      if (!order) return { error: "Esta cuenta ya fue cobrada o cerrada" as const };

      const isFree = parsed.data.payments.length === 0;
      if (isFree) {
        // A courtesy: its discount already has a reason and somebody who allowed it.
        const { billCents, paidCents } = await readBillCents(tx, order.id);
        const dishes = await tx.posOrderLine.count({
          where: { orderId: order.id, qty: { gt: 0 } },
        });
        if (dishes === 0) {
          return { error: "Esta cuenta está vacía. Ciérrala con Cancelar la cuenta" as const };
        }
        if (billCents > paidCents) return { error: "Agrega al menos una forma de pago" as const };
      }

      const methods = await tx.paymentMethodConfig.findMany({
        where: { locationId: ctx.location.id, isActive: true },
      });
      const methodById = new Map(methods.map((m) => [m.id, m]));
      const { terminal, activeSession } = await resolveTerminalAndSession(tx, ctx);

      let hasCashPayment = false;
      let anyOpensDrawer = false;
      let nonCashBillCents = 0;
      let cashBillCents = 0;
      let batchTipCents = 0;
      let batchCashExpectedDelta = 0;
      let batchChangeCents = 0;

      for (const entry of parsed.data.payments) {
        const method = methodById.get(entry.paymentMethodId);
        if (!method) return { error: "Método de pago no válido en esta sucursal" as const };
        if (method.opensCashDrawer) anyOpensDrawer = true;
        if (method.bucket === "CASH") {
          hasCashPayment = true;
          cashBillCents += entry.amountCents;
          batchCashExpectedDelta += entry.amountCents + entry.tipCents;
        } else {
          nonCashBillCents += entry.amountCents;
        }
        batchTipCents += entry.tipCents;
      }

      if (!activeSession) {
        // Every charge must land in an open shift so it shows up in the cut.
        return {
          error: "Abre la caja antes de cobrar. Así el cobro entra en el corte." as const,
        };
      }

      const alreadyPaidBill = order.payments.reduce(
        (acc, p) => acc + (p.amountCents - p.tipCents),
        0,
      );
      const baseBillTotal = order.totalCents - order.tipCents - order.roundingDiffCents;
      const pendingBillBeforeRounding = Math.max(0, baseBillTotal - alreadyPaidBill);

      const roundingRule =
        terminal && terminal.roundingIncrementCents > 1
          ? { incrementCents: terminal.roundingIncrementCents, method: "HALF_UP" as const }
          : null;

      const rounded = hasCashPayment
        ? applyOrderCashRounding({
            totalCents: pendingBillBeforeRounding,
            nonCashPaidCents: nonCashBillCents,
            rule: roundingRule,
            onlyRoundCashMethod: terminal?.onlyRoundCashMethod ?? true,
          })
        : {
            roundedOrderTotalCents: pendingBillBeforeRounding,
            cashDueCents: 0,
            roundingDiffCents: 0,
          };

      const totalBatchBillCents = nonCashBillCents + cashBillCents;
      if (totalBatchBillCents > rounded.roundedOrderTotalCents) {
        return { error: "El monto de pago excede el saldo pendiente de la cuenta" as const };
      }

      const remainingAfterBatch = rounded.roundedOrderTotalCents - totalBatchBillCents;
      if (!parsed.data.allowPartial && remainingAfterBatch > 0) {
        return {
          error: "El monto total ingresado no cubre el saldo completo de la cuenta" as const,
        };
      }

      const cashTenderMap = new Map<string, { tenderedCents: number; changeCents: number }>();

      for (const entry of parsed.data.payments) {
        const method = methodById.get(entry.paymentMethodId)!;
        const totalEntryCharge = entry.amountCents + entry.tipCents;
        let entryChangeCents = 0;

        if (method.bucket === "CASH") {
          const tendered = entry.tenderedCents ?? totalEntryCharge;
          const changeRes = calculateCashChange(totalEntryCharge, tendered);
          if (!changeRes.isValid) {
            return { error: changeRes.error ?? "Efectivo recibido insuficiente" };
          }
          entryChangeCents = changeRes.changeCents;
          batchChangeCents += entryChangeCents;
        }

        const paymentId = createId();
        await tx.orderPayment.create({
          data: {
            id: paymentId,
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            orderId: order.id,
            sessionId: activeSession?.id ?? null,
            paymentMethodId: method.id,
            uuid: entry.clientPaymentUuid ?? createId(),
            amountCents: totalEntryCharge,
            tipCents: entry.tipCents,
            isChange: false,
            status: "DONE",
            reference: entry.reference ?? null,
            createdByEmployeeId: ctx.operator?.employeeId ?? null,
            paidAt: new Date(),
          },
        });

        if (method.bucket === "CASH") {
          cashTenderMap.set(paymentId, {
            tenderedCents: entry.tenderedCents ?? totalEntryCharge,
            changeCents: entryChangeCents,
          });
        }
      }

      if (batchCashExpectedDelta > 0 && activeSession) {
        await tx.posSession.update({
          where: { id: activeSession.id },
          data: { expectedCashCents: { increment: batchCashExpectedDelta } },
        });
      }

      const newTipCents = order.tipCents + batchTipCents;
      const newRoundingDiffCents = order.roundingDiffCents + rounded.roundingDiffCents;
      const newTotalCents = baseBillTotal + newRoundingDiffCents + newTipCents;
      const newPaidCents = order.paidCents + totalBatchBillCents + batchTipCents;
      const isSettled = remainingAfterBatch === 0;

      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          // The bill belongs to the shift that charges it, not to the one that opened it.
          sessionId: activeSession?.id ?? null,
          tipCents: newTipCents,
          roundingDiffCents: newRoundingDiffCents,
          totalCents: newTotalCents,
          paidCents: newPaidCents,
          changeCents: order.changeCents + batchChangeCents,
          ...(isSettled
            ? { state: "PAID", paidAt: new Date(), billRequested: false }
            : {}),
        },
      });

      if (isSettled) await fireCoursesOnPayment(tx, order.id);

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido actualizado" as const };

      const receipt = isSettled
        ? await enqueueOrderReceiptPrintJob(tx, ctx, dto, "CUSTOMER_RECEIPT", {
            openCashDrawer: anyOpensDrawer,
            cashTenderedByPaymentId: cashTenderMap,
            device: parsed.data.device,
          })
        : null;

      await writePosAuditLog(tx, ctx, {
        action: isSettled ? "order.settled" : "order.partial_payment",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: {
          paidDeltaCents: totalBatchBillCents + batchTipCents,
          tipDeltaCents: batchTipCents,
          changeCents: batchChangeCents,
          settled: isSettled,
        },
      });

      const finalDto = await loadOrderDetailDto(tx, ctx, order.id);
      return {
        order: finalDto ?? dto,
        settled: isSettled,
        receiptText: receipt?.text ?? null,
        receiptRoute: receipt?.route ?? null,
        repeated: false,
      };
    });

    if (!res.order) return { ok: false, error: res.error ?? "No pudimos registrar el pago" };
    if (res.settled && !res.repeated) {
      try {
        const backflushResult = await runPosSaleBackflush(ctx.tenantCtx, res.order.id);
        if (!backflushResult.ok) {
          console.warn("[pos-checkout] POS sale backflush did not complete", {
            orderId: res.order.id,
            locationId: ctx.location.id,
            skippedReason: backflushResult.skippedReason ?? "UNKNOWN",
          });
        }
      } catch (backflushError) {
        console.warn("[pos-checkout] POS sale backflush failed", {
          orderId: res.order.id,
          locationId: ctx.location.id,
          error: backflushError instanceof Error ? backflushError.message : String(backflushError),
        });
      }
    }
    revalidateCheckoutPaths(res.order.tableId);
    return {
      ok: true,
      data: {
        order: res.order,
        settled: res.settled,
        receiptText: res.receiptText,
        receiptRoute: res.receiptRoute,
      },
    };
  } catch {
    return { ok: false, error: "No pudimos registrar el pago" };
  }
}
