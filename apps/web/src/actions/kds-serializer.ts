import type { Prisma, TenantDbClient, TenantTxClient } from "@dolphin/db";
import type {
  KdsTicketDto,
  KdsTicketLineDto,
} from "@/components/cocina/types";
import type { TenantSessionContext } from "@/lib/session";

export function parseKdsModifiers(
  raw: Prisma.JsonValue | null | undefined,
): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!name) continue;
    const customText =
      typeof obj.customText === "string" ? obj.customText.trim() : "";
    out.push(customText ? `${name}: ${customText}` : name);
  }
  return out;
}

export function summarizeEventPayload(
  raw: Prisma.JsonValue | null | undefined,
): string | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.reason === "string" && obj.reason.trim()) {
    return obj.reason.trim();
  }
  if (typeof obj.note === "string" && obj.note.trim()) {
    return obj.note.trim();
  }
  if (
    typeof obj.completedQty === "number" &&
    typeof obj.qty === "number" &&
    typeof obj.productName === "string"
  ) {
    return `${obj.productName}: ${obj.completedQty}/${obj.qty}`;
  }
  if (typeof obj.message === "string" && obj.message.trim()) {
    return obj.message.trim();
  }
  return null;
}

export const kdsOrderSelect = {
  id: true,
  orderNumber: true,
  dailyFolio: true,
  ticketCode: true,
  state: true,
  serviceType: true,
  source: true,
  tableId: true,
  guestCount: true,
  customerName: true,
  customerNote: true,
  kitchenNote: true,
  hasAllergy: true,
  allergyAckAt: true,
  kdsStatus: true,
  claimedAt: true,
  prepStartedAt: true,
  readyAt: true,
  deliveredAt: true,
  createdAt: true,
  updatedAt: true,
  table: { select: { name: true, tableNumber: true } },
  operatorEmployee: { select: { fullName: true } },
  createdByUser: { select: { name: true } },
  allergyAckByEmployee: { select: { fullName: true } },
  claimedByEmployee: { select: { fullName: true } },
  prepOrders: {
    select: { stationName: true },
    orderBy: { createdAt: "asc" as const },
  },
  lines: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      menuItemId: true,
      comboParentLineId: true,
      productNameSnapshot: true,
      qty: true,
      completedQty: true,
      kdsItemStatus: true,
      modifiersSnapshotJson: true,
      customerNote: true,
      kitchenNote: true,
      orderCourse: { select: { name: true, fired: true } },
      menuItem: {
        select: {
          categoryId: true,
          prepTimeMinutes: true,
          hasMedicalAllergyWarning: true,
          allergenTags: true,
          category: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.PosOrderSelect;

export type RawKdsOrder = Prisma.PosOrderGetPayload<{
  select: typeof kdsOrderSelect;
}>;

export function serializeKdsTicket(order: RawKdsOrder): KdsTicketDto {
  const stationSet = new Set<string>();
  for (const prep of order.prepOrders) {
    const clean = prep.stationName?.trim();
    if (clean) stationSet.add(clean);
  }

  const lines: KdsTicketLineDto[] = order.lines.map((line) => ({
    id: line.id,
    menuItemId: line.menuItemId,
    categoryId: line.menuItem.categoryId,
    categoryName: line.menuItem.category?.name ?? null,
    comboParentLineId: line.comboParentLineId,
    productNameSnapshot: line.productNameSnapshot,
    qty: Number(line.qty),
    completedQty: Number(line.completedQty),
    kdsItemStatus: line.kdsItemStatus,
    modifiers: parseKdsModifiers(line.modifiersSnapshotJson),
    customerNote: line.customerNote,
    kitchenNote: line.kitchenNote,
    prepTimeMinutes: line.menuItem.prepTimeMinutes,
    hasMedicalAllergyWarning: line.menuItem.hasMedicalAllergyWarning,
    allergenTags: line.menuItem.allergenTags,
    courseName: line.orderCourse?.name ?? null,
    courseFired: line.orderCourse ? line.orderCourse.fired : null,
  }));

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
    tableNumber: order.table?.tableNumber ?? null,
    guestCount: order.guestCount,
    waiterName:
      order.operatorEmployee?.fullName ?? order.createdByUser?.name ?? null,
    customerName: order.customerName,
    customerNote: order.customerNote,
    kitchenNote: order.kitchenNote,
    hasAllergy:
      order.hasAllergy ||
      lines.some((l) => l.hasMedicalAllergyWarning && l.qty > 0),
    allergyAckAtIso: order.allergyAckAt?.toISOString() ?? null,
    allergyAckByName: order.allergyAckByEmployee?.fullName ?? null,
    kdsStatus: order.kdsStatus,
    claimedByName: order.claimedByEmployee?.fullName ?? null,
    claimedAtIso: order.claimedAt?.toISOString() ?? null,
    prepStartedAtIso: order.prepStartedAt?.toISOString() ?? null,
    readyAtIso: order.readyAt?.toISOString() ?? null,
    deliveredAtIso: order.deliveredAt?.toISOString() ?? null,
    createdAtIso: order.createdAt.toISOString(),
    updatedAtIso: order.updatedAt.toISOString(),
    stationNames: Array.from(stationSet),
    lines,
  };
}

export async function loadKdsTicketDto(
  txOrDb: TenantTxClient | TenantDbClient,
  ctx: TenantSessionContext,
  orderId: string,
): Promise<KdsTicketDto | null> {
  const order = await txOrDb.posOrder.findFirst({
    where: { id: orderId, locationId: ctx.location.id },
    select: kdsOrderSelect,
  });
  if (!order) return null;
  return serializeKdsTicket(order);
}
