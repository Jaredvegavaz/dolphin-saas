import type { getTenantDb, Prisma } from "@dolphin/db";
import { formatMxn } from "@/components/pos/types";
import {
  buildOrderTimeline,
  type OrderTimelineStep,
  type TimelineNote,
} from "@/lib/order-timeline";

const NOTE_KIND_BY_ACTION: Record<string, TimelineNote["kind"]> = {
  "order.pre_bill_requested": "PRE_BILL",
  "waiter.pre_bill_requested": "PRE_BILL",
  "order.table_transferred": "TRANSFER",
  "order.split_by_items": "SPLIT",
  "waiter.account_voided": "VOID",
};

function readText(metadata: Prisma.JsonValue, key: string): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = metadata[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** The caller has already checked that the order belongs to the branch in session. */
export async function loadOrderTimeline(
  db: ReturnType<typeof getTenantDb>,
  orderId: string,
): Promise<OrderTimelineStep[]> {
  const [order, dishEvents, auditLogs, adjustments] = await Promise.all([
    db.posOrder.findFirst({
      where: { id: orderId },
      select: {
        createdAt: true,
        source: true,
        isRefund: true,
        operatorEmployee: { select: { fullName: true } },
        createdByUser: { select: { name: true } },
        splitParentOrder: { select: { orderNumber: true } },
        payments: {
          where: { status: "DONE" },
          select: {
            paidAt: true,
            amountCents: true,
            tipCents: true,
            isChange: true,
            paymentMethod: { select: { name: true } },
            createdByEmployee: { select: { fullName: true } },
          },
        },
        refundOrders: {
          // The newer ones are told by their adjustment, with the reason and who allowed them.
          where: { refundAdjustment: null },
          select: {
            createdAt: true,
            totalCents: true,
            operatorEmployee: { select: { fullName: true } },
            createdByUser: { select: { name: true } },
          },
        },
      },
    }),
    db.dishEvent.findMany({
      where: { orderLine: { orderId } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        type: true,
        createdAt: true,
        qty: true,
        stationName: true,
        orderLine: { select: { id: true, comboParentLineId: true, productNameSnapshot: true } },
        employee: { select: { fullName: true } },
        recordedByEmployee: { select: { fullName: true } },
        recordedByUser: { select: { name: true } },
      },
    }),
    db.auditLog.findMany({
      where: {
        entityType: "PosOrder",
        entityId: orderId,
        action: { in: Object.keys(NOTE_KIND_BY_ACTION) },
      },
      select: {
        action: true,
        createdAt: true,
        metadata: true,
        actorEmployee: { select: { fullName: true } },
        actorUser: { select: { name: true } },
      },
    }),
    db.orderAdjustment.findMany({
      where: { OR: [{ orderId }, { refundOrderId: orderId }] },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        kind: true,
        createdAt: true,
        orderLineId: true,
        description: true,
        amountCents: true,
        discountBps: true,
        reason: true,
        employee: { select: { fullName: true } },
        user: { select: { name: true } },
        approvedByEmployee: { select: { fullName: true } },
      },
    }),
  ]);
  if (!order) return [];

  const tableIds = auditLogs.flatMap((log) =>
    [readText(log.metadata, "fromTableId"), readText(log.metadata, "toTableId")].flatMap(
      (id) => id ?? [],
    ),
  );
  const tables =
    tableIds.length > 0
      ? await db.restaurantTable.findMany({
          where: { id: { in: tableIds } },
          select: { id: true, name: true },
        })
      : [];
  const tableName = (id: string | null) => tables.find((table) => table.id === id)?.name ?? null;

  const voidedLineIds = new Set(
    adjustments.flatMap((row) => (row.kind === "DISH_VOID" ? (row.orderLineId ?? []) : [])),
  );
  const isToldByAdjustment = ({ type, orderLine }: (typeof dishEvents)[number]) =>
    type === "CANCELLED" && voidedLineIds.has(orderLine.comboParentLineId ?? orderLine.id);
  const accountVoided = adjustments.some((row) => row.kind === "ACCOUNT_VOID");
  const toldLogs = auditLogs.filter(
    (log) => !(accountVoided && NOTE_KIND_BY_ACTION[log.action] === "VOID"),
  );

  const notes: TimelineNote[] = toldLogs.map((log) => ({
    at: log.createdAt,
    kind: NOTE_KIND_BY_ACTION[log.action]!,
    actorName: log.actorEmployee?.fullName ?? log.actorUser?.name ?? null,
    detail:
      log.action === "order.table_transferred"
        ? [tableName(readText(log.metadata, "fromTableId")), tableName(readText(log.metadata, "toTableId"))]
            .filter(Boolean)
            .join(" → ") || null
        : readText(log.metadata, "reason"),
  }));
  for (const refund of order.refundOrders) {
    notes.push({
      at: refund.createdAt,
      kind: "REFUND",
      actorName: refund.operatorEmployee?.fullName ?? refund.createdByUser?.name ?? null,
      detail: formatMxn(Math.abs(refund.totalCents)),
    });
  }

  return buildOrderTimeline({
    openedAt: order.createdAt,
    openedByName: order.operatorEmployee?.fullName ?? order.createdByUser?.name ?? null,
    source: order.source,
    isRefund: order.isRefund,
    splitFromOrderNumber: order.splitParentOrder?.orderNumber ?? null,
    dishEvents: dishEvents.filter((event) => !isToldByAdjustment(event)).map((event) => ({
      type: event.type,
      at: event.createdAt,
      qty: event.qty,
      dish: event.orderLine.productNameSnapshot,
      employeeName:
        event.employee?.fullName ??
        // The owner sells without a PIN, so there is no employee to name.
        (event.type === "SENT" || event.type === "CANCELLED"
          ? (event.recordedByUser?.name ?? null)
          : null),
      recordedByName: event.recordedByEmployee?.fullName ?? event.recordedByUser?.name ?? null,
      stationName: event.stationName,
    })),
    notes,
    adjustments: adjustments.map((row) => ({
      at: row.createdAt,
      kind: row.kind,
      actorName: row.employee?.fullName ?? row.user?.name ?? null,
      description: row.description,
      amountCents: row.amountCents,
      discountBps: row.discountBps,
      reason: row.reason,
      approvedByName: row.approvedByEmployee?.fullName ?? null,
    })),
    payments: order.payments
      .filter((payment) => !payment.isChange)
      .map((payment) => ({
        at: payment.paidAt,
        amountCents: payment.amountCents,
        tipCents: payment.tipCents,
        methodName: payment.paymentMethod.name,
        employeeName: payment.createdByEmployee?.fullName ?? null,
      })),
  });
}
