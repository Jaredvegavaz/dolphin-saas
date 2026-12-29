"use server";

import { revalidatePath } from "next/cache";
import {
  createId,
  PermissionDeniedError,
  Prisma,
  withTenantTransaction,
} from "@dolphin/db";
import type { OrderDetailDrawerDto, PosActionResult } from "@/components/pos/types";
import { loadOrderAllowance, requireManagerApproval } from "@/lib/manager-approval";
import { recordOrderAdjustment } from "@/lib/order-adjustments";
import { lockOpenShifts, lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import { computeOrderRefundCaps, createRefundOrderSchema, type CreateRefundOrderInput } from "@/schemas/pos";
import { getOrderDetailDrawerData } from "./pos-board-query";
import {
  allocateDailyOrderMeta,
  assertEffectivePosPermission,
  resolveTerminalAndSession,
  writePosAuditLog,
} from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { enqueueOrderReceiptPrintJob } from "./pos-printing-helpers";

function scaleCentsHalfUp(cents: number, numQty: number, denQty: number): number {
  const scaledNum = Math.round(numQty * 10_000);
  const scaledDen = Math.round(denQty * 10_000);
  if (scaledDen <= 0) return 0;
  return Math.round((cents * scaledNum) / scaledDen);
}

export async function fetchOrderDetailAction(
  orderId: string,
): Promise<PosActionResult<OrderDetailDrawerDto>> {
  if (!orderId || orderId.trim().length === 0) {
    return { ok: false, error: "Pedido inválido" };
  }
  const ctx = await requireTenantContext();
  const detail = await getOrderDetailDrawerData(ctx, orderId.trim());
  if (!detail) {
    return { ok: false, error: "Pedido no encontrado en esta sucursal" };
  }
  return { ok: true, data: detail };
}

export async function createRefundOrderAction(
  rawInput: CreateRefundOrderInput,
): Promise<PosActionResult<{ refundOrderId: string; orderNumber: string }>> {
  const parsed = createRefundOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de devolución inválidos" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canSettlePayments");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "Tu puesto no permite devolver dinero",
      };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOpenShifts(tx, ctx.location.id);
      await lockOrder(tx, parsed.data.originalOrderId);
      const original = await tx.posOrder.findFirst({
        where: {
          id: parsed.data.originalOrderId,
          locationId: ctx.location.id,
          isRefund: false,
          state: { in: ["PAID", "POSTED"] },
        },
        include: {
          lines: true,
          refundOrders: {
            include: {
              lines: { select: { refundedOrderLineId: true, qty: true } },
            },
          },
        },
      });
      if (!original) {
        return { error: "Solo se pueden reembolsar órdenes pagadas" as const };
      }

      const method = await tx.paymentMethodConfig.findFirst({
        where: { id: parsed.data.paymentMethodId, locationId: ctx.location.id, isActive: true },
      });
      if (!method) {
        return { error: "Método de pago para devolución no válido" as const };
      }

      const { terminal, activeSession } = await resolveTerminalAndSession(tx, ctx);
      if (method.bucket === "CASH" && !activeSession) {
        return {
          error: "Abre un turno de caja para emitir devoluciones en efectivo" as const,
        };
      }

      const caps = computeOrderRefundCaps(
        original.lines.map((l) => ({ id: l.id, qty: Number(l.qty) })),
        original.refundOrders.flatMap((r) =>
          r.lines.map((l) => ({
            refundedOrderLineId: l.refundedOrderLineId,
            qty: Number(l.qty),
          })),
        ),
      );

      const approval = await requireManagerApproval(tx, ctx, {
        allowedAlone: (await loadOrderAllowance(tx, ctx)).canVoidAlone,
        managerPin: parsed.data.managerPin,
      });
      if (!approval.ok) return { error: approval.error };

      const originalLineById = new Map(original.lines.map((l) => [l.id, l]));
      const seenLineIds = new Set<string>();

      let totalRefundExcl = 0;
      let totalRefundTax = 0;
      let totalRefundIncl = 0;

      const linesToInsert: Array<{
        originalLine: (typeof original.lines)[number];
        refundQty: number;
        exclCents: number;
        taxCents: number;
        inclCents: number;
      }> = [];

      for (const reqLine of parsed.data.lines) {
        if (seenLineIds.has(reqLine.originalLineId)) {
          return { error: "No repitas el mismo artículo en la devolución" as const };
        }
        seenLineIds.add(reqLine.originalLineId);

        const origLine = originalLineById.get(reqLine.originalLineId);
        const origQty = origLine ? Number(origLine.qty) : 0;
        if (!origLine || origQty <= 0) {
          return { error: "Artículo no encontrado en el pedido original" as const };
        }
        const remainingCap = caps.get(origLine.id) ?? 0;
        if (reqLine.qty > remainingCap + 0.0001) {
          return {
            error: `La cantidad a devolver de "${origLine.productNameSnapshot}" excede el saldo reembolsable (${remainingCap})` as const,
          };
        }

        const incl = -scaleCentsHalfUp(origLine.subtotalInclCents, reqLine.qty, origQty);
        const excl = -scaleCentsHalfUp(origLine.subtotalExclCents, reqLine.qty, origQty);
        const tax = incl - excl;

        totalRefundExcl += excl;
        totalRefundTax += tax;
        totalRefundIncl += incl;

        linesToInsert.push({
          originalLine: origLine,
          refundQty: -reqLine.qty,
          exclCents: excl,
          taxCents: tax,
          inclCents: incl,
        });
      }

      if (totalRefundIncl >= 0) {
        return { error: "El monto total de devolución debe ser mayor a $0.00" as const };
      }

      const folioMeta = await allocateDailyOrderMeta(
        tx,
        ctx,
        activeSession?.openedAt ?? null,
      );

      const refundOrder = await tx.posOrder.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          uuid: createId(),
          sessionId: activeSession?.id ?? null,
          terminalConfigId: terminal?.id ?? original.terminalConfigId,
          orderNumber: folioMeta.orderNumber,
          dailyFolio: folioMeta.dailyFolio,
          ticketCode: folioMeta.ticketCode,
          state: "PAID",
          serviceType: original.serviceType,
          source: "POS",
          tableId: null,
          guestCount: 1,
          operatorEmployeeId: ctx.operator?.employeeId ?? null,
          createdByUserId: ctx.actorUserId,
          customerName: original.customerName,
          pricelistId: original.pricelistId,
          fiscalPositionId: original.fiscalPositionId,
          isRefund: true,
          refundedOrderId: original.id,
          subtotalExclCents: totalRefundExcl,
          taxCents: totalRefundTax,
          discountCents: 0,
          tipCents: 0,
          roundingDiffCents: 0,
          totalCents: totalRefundIncl,
          paidCents: totalRefundIncl,
          changeCents: 0,
          customerNote: `Devolución de ${original.orderNumber}: ${parsed.data.reason}`,
          kdsStatus: "DELIVERED",
          paidAt: new Date(),
        },
      });

      for (const item of linesToInsert) {
        await tx.posOrderLine.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            orderId: refundOrder.id,
            uuid: createId(),
            menuItemId: item.originalLine.menuItemId,
            variantId: item.originalLine.variantId,
            refundedOrderLineId: item.originalLine.id,
            productNameSnapshot: item.originalLine.productNameSnapshot,
            qty: item.refundQty,
            completedQty: item.refundQty,
            unitPriceCents: item.originalLine.unitPriceCents,
            modifierExtraCents: item.originalLine.modifierExtraCents,
            discountBps: item.originalLine.discountBps,
            subtotalExclCents: item.exclCents,
            taxCents: item.taxCents,
            subtotalInclCents: item.inclCents,
            taxSnapshotJson: item.originalLine.taxSnapshotJson as Prisma.InputJsonValue,
            modifiersSnapshotJson:
              item.originalLine.modifiersSnapshotJson === null
                ? Prisma.JsonNull
                : (item.originalLine.modifiersSnapshotJson as Prisma.InputJsonValue),
            customerNote: parsed.data.reason,
            kdsItemStatus: "DELIVERED",
          },
        });
      }

      await tx.orderPayment.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          orderId: refundOrder.id,
          sessionId: activeSession?.id ?? null,
          paymentMethodId: method.id,
          uuid: createId(),
          amountCents: totalRefundIncl,
          tipCents: 0,
          isChange: false,
          status: "DONE",
          reference: `REF-${original.orderNumber}`,
          createdByEmployeeId: ctx.operator?.employeeId ?? null,
          paidAt: new Date(),
        },
      });

      if (method.bucket === "CASH" && activeSession) {
        await tx.posSession.update({
          where: { id: activeSession.id },
          data: {
            expectedCashCents: { increment: totalRefundIncl },
          },
        });
      }

      await recordOrderAdjustment(tx, ctx, {
        orderId: original.id,
        kind: "REFUND",
        refundOrderId: refundOrder.id,
        description: linesToInsert
          .map((item) => `${-item.refundQty}× ${item.originalLine.productNameSnapshot}`)
          .join(", "),
        amountCents: -totalRefundIncl,
        reason: parsed.data.reason,
        approvedByEmployeeId: approval.approvedByEmployeeId,
      });

      const refundDto = await loadOrderDetailDto(tx, ctx, refundOrder.id);
      if (refundDto) {
        await enqueueOrderReceiptPrintJob(tx, ctx, refundDto, "CUSTOMER_RECEIPT", {
          openCashDrawer: method.opensCashDrawer,
        });
      }

      await writePosAuditLog(tx, ctx, {
        action: "order.refund_created",
        entityType: "PosOrder",
        entityId: refundOrder.id,
        metadata: {
          originalOrderId: original.id,
          originalOrderNumber: original.orderNumber,
          refundTotalCents: totalRefundIncl,
          reason: parsed.data.reason,
        },
      });

      return { refundOrderId: refundOrder.id, orderNumber: refundOrder.orderNumber };
    });

    if (res.error !== undefined) return { ok: false, error: res.error };
    revalidatePath("/app/pedidos");
    revalidatePath("/app/finanzas");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos emitir la devolución" };
  }
}
