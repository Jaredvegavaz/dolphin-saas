import { getTenantDb } from "@dolphin/db";
import { getTodayDateString, getZonedDateRange } from "@dolphin/domain";
import type {
  OrderDetailDrawerDto,
  OrdersBoardBootstrap,
  OrdersBoardRowDto,
} from "@/components/pos/types";
import { loadOrderAllowance } from "@/lib/manager-approval";
import type { TenantSessionContext } from "@/lib/session";
import { computeOrderRefundCaps } from "@/schemas/pos";
import { getPosPermissionsDto } from "./pos-engine";
import { loadOrderTimeline } from "./order-timeline-query";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { buildCustomerReceiptTextFromOrder } from "./pos-printing-helpers";

export async function getOrdersBoardBootstrap(
  ctx: TenantSessionContext,
): Promise<OrdersBoardBootstrap> {
  const db = getTenantDb(ctx.tenantCtx);
  const todayStr = getTodayDateString(ctx.location.timezone);
  const { start: todayStart } = getZonedDateRange(todayStr, ctx.location.timezone);

  const [orders, paymentMethods] = await Promise.all([
    db.posOrder.findMany({
      where: {
        locationId: ctx.location.id,
        OR: [{ state: "DRAFT" }, { createdAt: { gte: todayStart } }],
      },
      orderBy: { createdAt: "desc" },
      take: 80,
      include: {
        table: { select: { name: true } },
        operatorEmployee: { select: { fullName: true } },
        lines: {
          select: { id: true, qty: true, comboParentLineId: true },
        },
        refundOrders: {
          include: {
            lines: { select: { refundedOrderLineId: true, qty: true } },
          },
        },
      },
    }),
    db.paymentMethodConfig.findMany({
      where: { locationId: ctx.location.id, isActive: true },
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
    }),
  ]);

  const rows: OrdersBoardRowDto[] = orders.map((order) => {
    const existingRefundLines = order.refundOrders.flatMap((r) =>
      r.lines.map((l) => ({
        refundedOrderLineId: l.refundedOrderLineId,
        qty: Number(l.qty),
      })),
    );
    const caps = computeOrderRefundCaps(
      order.lines.map((l) => ({ id: l.id, qty: Number(l.qty) })),
      existingRefundLines,
    );
    let refundableItemCount = 0;
    for (const qty of caps.values()) {
      if (qty > 0) refundableItemCount += 1;
    }

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      dailyFolio: order.dailyFolio,
      ticketCode: order.ticketCode,
      state: order.state,
      serviceType: order.serviceType,
      source: order.source,
      tableId: order.tableId,
      tableName: order.table?.name ?? null,
      guestCount: order.guestCount,
      operatorName: order.operatorEmployee?.fullName ?? null,
      customerName: order.customerName,
      isRefund: order.isRefund,
      refundedOrderId: order.refundedOrderId,
      splitParentOrderId: order.splitParentOrderId,
      subtotalExclCents: order.subtotalExclCents,
      taxCents: order.taxCents,
      discountCents: order.discountCents,
      tipCents: order.tipCents,
      totalCents: order.totalCents,
      paidCents: order.paidCents,
      hasAllergy: order.hasAllergy,
      billRequested: order.billRequested,
      kdsStatus: order.kdsStatus,
      createdAtIso: order.createdAt.toISOString(),
      paidAtIso: order.paidAt?.toISOString() ?? null,
      itemCount: order.lines.filter((l) => Number(l.qty) !== 0 && !l.comboParentLineId).length,
      refundableItemCount: order.isRefund ? 0 : refundableItemCount,
    };
  });

  return {
    locationId: ctx.location.id,
    locationName: ctx.location.name,
    timezone: ctx.location.timezone,
    orders: rows,
    paymentMethods: paymentMethods.map((pm) => ({
      id: pm.id,
      name: pm.name,
      bucket: pm.bucket,
      satFormaPagoCode: pm.satFormaPagoCode,
      opensCashDrawer: pm.opensCashDrawer,
      sequence: pm.sequence,
    })),
    permissions: getPosPermissionsDto(ctx, await loadOrderAllowance(db, ctx)),
  };
}

export async function getOrderDetailDrawerData(
  ctx: TenantSessionContext,
  orderId: string,
): Promise<OrderDetailDrawerDto | null> {
  const db = getTenantDb(ctx.tenantCtx);
  const detail = await loadOrderDetailDto(
    db as unknown as Parameters<typeof loadOrderDetailDto>[0],
    ctx,
    orderId,
  );
  if (!detail) return null;

  const existingRefunds = await db.posOrder.findMany({
    where: { refundedOrderId: orderId, isRefund: true },
    include: {
      lines: { select: { refundedOrderLineId: true, qty: true } },
    },
  });
  const caps = computeOrderRefundCaps(
    detail.lines.map((l) => ({ id: l.id, qty: l.qty })),
    existingRefunds.flatMap((r) =>
      r.lines.map((l) => ({
        refundedOrderLineId: l.refundedOrderLineId,
        qty: Number(l.qty),
      })),
    ),
  );

  const latestReceiptJob = detail.printJobs.find(
    (j) => j.jobType === "CUSTOMER_RECEIPT" || j.jobType === "PRE_BILL",
  );
  const receiptText =
    latestReceiptJob?.payloadText ??
    buildCustomerReceiptTextFromOrder(ctx, detail, {
      isPreBill: detail.state === "DRAFT",
    }).text;

  const refundableLines =
    detail.isRefund || detail.state === "DRAFT" || detail.state === "CANCELLED"
      ? []
      : detail.lines
          .filter((l) => l.qty > 0 && l.subtotalInclCents > 0)
          .map((l) => ({
            lineId: l.id,
            productNameSnapshot: l.productNameSnapshot,
            originalQty: l.qty,
            remainingQty: caps.get(l.id) ?? 0,
            unitTotalInclCents: Math.round(l.subtotalInclCents / l.qty),
          }))
          .filter((l) => l.remainingQty > 0);

  return {
    order: detail,
    receiptText,
    timeline: await loadOrderTimeline(db, orderId),
    refundableLines,
  };
}
