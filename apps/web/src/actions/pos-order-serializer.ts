import { Prisma, type TenantDbClient, type TenantTxClient } from "@dolphin/db";
import type {
  PosOrderDetailDto,
  PosOrderLineDto,
  PosOrderPaymentDto,
  PosPrintJobDto,
} from "@/components/pos/types";
import type { TenantSessionContext } from "@/lib/session";

export interface ParsedModifierSnapshot {
  optionId?: string;
  groupId?: string;
  name: string;
  priceExtraCents: number;
  customText?: string;
}

export interface ParsedTaxSnapshot {
  id?: string;
  code?: string;
  name?: string;
  rateBps: number;
  amountCents: number;
}

export function parseModifiersJson(
  raw: Prisma.JsonValue | null | undefined,
): ParsedModifierSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: ParsedModifierSnapshot[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name : null;
    if (!name) continue;
    const priceExtraCents =
      typeof obj.priceExtraCents === "number" && Number.isFinite(obj.priceExtraCents)
        ? obj.priceExtraCents
        : 0;
    out.push({
      optionId: typeof obj.optionId === "string" ? obj.optionId : undefined,
      groupId: typeof obj.groupId === "string" ? obj.groupId : undefined,
      name,
      priceExtraCents,
      customText: typeof obj.customText === "string" ? obj.customText : undefined,
    });
  }
  return out;
}

export function parseTaxSnapshotJson(
  raw: Prisma.JsonValue | null | undefined,
): ParsedTaxSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: ParsedTaxSnapshot[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const rateBps =
      typeof obj.rateBps === "number" && Number.isFinite(obj.rateBps)
        ? obj.rateBps
        : 0;
    out.push({
      id: typeof obj.id === "string" ? obj.id : undefined,
      code: typeof obj.code === "string" ? obj.code : undefined,
      name: typeof obj.name === "string" ? obj.name : undefined,
      rateBps,
      amountCents:
        typeof obj.amountCents === "number" && Number.isFinite(obj.amountCents)
          ? obj.amountCents
          : 0,
    });
  }
  return out;
}

export function formatModifiersText(
  modifiers: ReadonlyArray<ParsedModifierSnapshot>,
): string | null {
  if (modifiers.length === 0) return null;
  return modifiers
    .map((m) => (m.customText ? `${m.name}: ${m.customText}` : m.name))
    .join(", ");
}

export async function loadOrderDetailDto(
  tx: TenantTxClient | TenantDbClient,
  ctx: TenantSessionContext,
  orderId: string,
): Promise<PosOrderDetailDto | null> {
  const order = await tx.posOrder.findFirst({
    where: { id: orderId, locationId: ctx.location.id },
    include: {
      table: { select: { name: true } },
      operatorEmployee: { select: { fullName: true } },
      pricelist: { select: { name: true } },
      courses: { orderBy: [{ index: "asc" }, { createdAt: "asc" }] },
      lines: {
        orderBy: { createdAt: "asc" },
        include: { prepLines: { select: { deltaQty: true } } },
      },
      payments: {
        orderBy: { paidAt: "asc" },
        include: { paymentMethod: { select: { name: true, bucket: true } } },
      },
      printJobs: { orderBy: { createdAt: "desc" }, take: 12 },
      splitChildOrders: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          orderNumber: true,
          state: true,
          totalCents: true,
          paidCents: true,
        },
      },
    },
  });

  if (!order) return null;

  const lines: PosOrderLineDto[] = order.lines.map((line) => {
    const qty = Number(line.qty);
    const sentQty = line.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0);
    const unsentDeltaQty = Math.round((qty - sentQty) * 10000) / 10000;
    return {
      id: line.id,
      uuid: line.uuid,
      menuItemId: line.menuItemId,
      variantId: line.variantId,
      orderCourseId: line.orderCourseId,
      comboParentLineId: line.comboParentLineId,
      refundedOrderLineId: line.refundedOrderLineId,
      productNameSnapshot: line.productNameSnapshot,
      qty,
      sentQty: Math.round(sentQty * 10000) / 10000,
      unsentDeltaQty,
      completedQty: Number(line.completedQty),
      unitPriceCents: line.unitPriceCents,
      modifierExtraCents: line.modifierExtraCents,
      discountBps: line.discountBps,
      subtotalExclCents: line.subtotalExclCents,
      taxCents: line.taxCents,
      subtotalInclCents: line.subtotalInclCents,
      modifiers: parseModifiersJson(line.modifiersSnapshotJson),
      taxBreakdown: parseTaxSnapshotJson(line.taxSnapshotJson),
      customerNote: line.customerNote,
      kitchenNote: line.kitchenNote,
      kdsItemStatus: line.kdsItemStatus,
      createdAtIso: line.createdAt.toISOString(),
    };
  });

  const payments: PosOrderPaymentDto[] = order.payments.map((p) => ({
    id: p.id,
    paymentMethodId: p.paymentMethodId,
    paymentMethodName: p.paymentMethod.name,
    bucket: p.paymentMethod.bucket,
    amountCents: p.amountCents,
    tipCents: p.tipCents,
    isChange: p.isChange,
    status: p.status,
    reference: p.reference,
    paidAtIso: p.paidAt.toISOString(),
  }));

  const printJobs: PosPrintJobDto[] = order.printJobs.map((j) => ({
    id: j.id,
    jobType: j.jobType,
    status: j.status,
    payloadText: j.payloadText,
    escposBase64: j.escposBase64,
    createdAtIso: j.createdAt.toISOString(),
    printedAtIso: j.printedAt?.toISOString() ?? null,
  }));

  return {
    id: order.id,
    uuid: order.uuid,
    orderNumber: order.orderNumber,
    dailyFolio: order.dailyFolio,
    ticketCode: order.ticketCode,
    state: order.state,
    serviceType: order.serviceType,
    source: order.source,
    tableId: order.tableId,
    tableName: order.table?.name ?? null,
    guestCount: order.guestCount,
    billRequested: order.billRequested,
    operatorEmployeeId: order.operatorEmployeeId,
    operatorName: order.operatorEmployee?.fullName ?? null,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    pricelistId: order.pricelistId,
    pricelistName: order.pricelist?.name ?? null,
    isRefund: order.isRefund,
    refundedOrderId: order.refundedOrderId,
    splitParentOrderId: order.splitParentOrderId,
    subtotalExclCents: order.subtotalExclCents,
    taxCents: order.taxCents,
    discountCents: order.discountCents,
    tipCents: order.tipCents,
    roundingDiffCents: order.roundingDiffCents,
    totalCents: order.totalCents,
    paidCents: order.paidCents,
    changeCents: order.changeCents,
    customerNote: order.customerNote,
    kitchenNote: order.kitchenNote,
    hasAllergy: order.hasAllergy,
    kdsStatus: order.kdsStatus,
    createdAtIso: order.createdAt.toISOString(),
    paidAtIso: order.paidAt?.toISOString() ?? null,
    courses: order.courses.map((c) => ({
      id: c.id,
      name: c.name,
      index: c.index,
      fired: c.fired,
      firedAtIso: c.firedAt?.toISOString() ?? null,
    })),
    lines,
    payments,
    printJobs,
    splitChildren: order.splitChildOrders.map((child) => ({
      id: child.id,
      orderNumber: child.orderNumber,
      state: child.state,
      totalCents: child.totalCents,
      paidCents: child.paidCents,
    })),
  };
}
