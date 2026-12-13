import { createId, Prisma, type TenantTxClient } from "@dolphin/db";
import type { PublicQrActiveOrderSummaryDto } from "@/components/storefront/types";
import {
  formatModifiersText,
  parseModifiersJson,
} from "./pos-order-serializer";
import {
  allocateBranchDailyOrderMeta,
  type BranchPricingScope,
} from "./storefront-dispatch-helpers";

export interface RawQrOrderSnapshot {
  orderNumber: string;
  dailyFolio: number;
  kdsStatus: "PENDING" | "IN_PREP" | "READY" | "DELIVERED";
  totalCents: number;
  lines: Array<{
    id: string;
    productNameSnapshot: string;
    qty: Prisma.Decimal | number;
    subtotalInclCents: number;
    modifiersSnapshotJson: Prisma.JsonValue | null | undefined;
    kdsItemStatus: "PENDING" | "IN_PREP" | "READY" | "DELIVERED" | "CANCELLED";
  }>;
}

export function serializeQrActiveOrderSummary(
  order: RawQrOrderSnapshot,
): PublicQrActiveOrderSummaryDto {
  return {
    orderNumber: order.orderNumber,
    dailyFolio: order.dailyFolio,
    kdsStatus: order.kdsStatus,
    totalCents: order.totalCents,
    itemCount: order.lines.reduce((sum, l) => sum + Number(l.qty), 0),
    lines: order.lines.map((l) => ({
      id: l.id,
      productNameSnapshot: l.productNameSnapshot,
      qty: Number(l.qty),
      subtotalInclCents: l.subtotalInclCents,
      modifiersText: formatModifiersText(
        parseModifiersJson(l.modifiersSnapshotJson),
      ),
      kdsItemStatus: l.kdsItemStatus,
    })),
  };
}

export async function createDefaultQrTableOrder(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  params: {
    tableId: string;
    customerName: string | null;
    sessionId: string | null;
    terminalConfigId: string | null;
    activeSessionOpenedAt: Date | null;
    pricelistId: string | null;
    fiscalPositionId: string | null;
  },
) {
  const folioMeta = await allocateBranchDailyOrderMeta(
    tx,
    scope,
    params.activeSessionOpenedAt,
  );
  const created = await tx.posOrder.create({
    data: {
      id: createId(),
      organizationId: scope.organizationId,
      locationId: scope.locationId,
      uuid: createId(),
      sessionId: params.sessionId,
      terminalConfigId: params.terminalConfigId,
      orderNumber: folioMeta.orderNumber,
      dailyFolio: folioMeta.dailyFolio,
      ticketCode: folioMeta.ticketCode,
      state: "DRAFT",
      serviceType: "DINE_IN",
      source: "MOBILE_QR",
      tableId: params.tableId,
      guestCount: 1,
      customerName: params.customerName,
      pricelistId: params.pricelistId,
      fiscalPositionId: params.fiscalPositionId,
      kdsStatus: "PENDING",
    },
  });

  const templates = await tx.courseTemplate.findMany({
    where: { OR: [{ locationId: null }, { locationId: scope.locationId }] },
    orderBy: { sequence: "asc" },
  });
  const defaultCourses =
    templates.length > 0
      ? templates.map((t, idx) => ({ name: t.name, index: idx + 1 }))
      : [
          { name: "Entradas", index: 1 },
          { name: "Platos Fuertes", index: 2 },
          { name: "Postres", index: 3 },
        ];
  for (const crs of defaultCourses) {
    await tx.orderCourse.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        orderId: created.id,
        uuid: createId(),
        name: crs.name,
        index: crs.index,
        fired: false,
      },
    });
  }

  return tx.posOrder.findFirstOrThrow({
    where: { id: created.id },
    include: {
      courses: { orderBy: [{ index: "asc" }, { createdAt: "asc" }] },
      prepOrders: { select: { id: true } },
      lines: { select: { uuid: true } },
    },
  });
}
