import type { Prisma, TenantDbClient, TenantTxClient } from "@dolphin/db";
import type {
  KdsTicketDto,
  KdsTicketLineDto,
} from "@/components/cocina/types";
import { isKitchenLineDone, selectKitchenLines } from "@/lib/kitchen-lines";
import {
  loadKitchenRouting,
  resolveScreenStationId,
  type KitchenRouting,
} from "@/lib/kitchen-routing";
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
      takenByEmployeeId: true,
      takenByEmployee: { select: { fullName: true } },
      modifiersSnapshotJson: true,
      customerNote: true,
      kitchenNote: true,
      orderCourse: { select: { name: true, fired: true, firedAt: true } },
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

function joinNotes(...notes: Array<string | null | undefined>): string | null {
  const present = new Set(notes.map((note) => note?.trim()).filter(Boolean));
  return present.size > 0 ? [...present].join(" · ") : null;
}

/** Only what is cooked: cancelled dishes are left out and combos arrive as their dishes. */
export function serializeKdsTicket(order: RawKdsOrder, routing: KitchenRouting): KdsTicketDto {
  const active = order.lines.filter(
    (line) => Number(line.qty) > 0 && line.kdsItemStatus !== "CANCELLED",
  );
  const combosById = new Map(active.map((line) => [line.id, line]));

  const lines: KdsTicketLineDto[] = selectKitchenLines(active).map((line) => {
    const combo = line.comboParentLineId ? combosById.get(line.comboParentLineId) : undefined;
    return {
      id: line.id,
      stationId: resolveScreenStationId(routing, {
        menuItemId: line.menuItemId,
        categoryId: line.menuItem.categoryId,
      }),
      categoryName: line.menuItem.category?.name ?? null,
      comboName: combo?.productNameSnapshot ?? null,
      productNameSnapshot: line.productNameSnapshot,
      qty: Number(line.qty),
      completedQty: Number(line.completedQty),
      kdsItemStatus: line.kdsItemStatus,
      takenByEmployeeId: line.takenByEmployeeId,
      takenByName: line.takenByEmployee?.fullName ?? null,
      modifiers: parseKdsModifiers(line.modifiersSnapshotJson),
      customerNote: joinNotes(combo?.customerNote, line.customerNote),
      kitchenNote: joinNotes(combo?.kitchenNote, line.kitchenNote),
      prepTimeMinutes: line.menuItem.prepTimeMinutes,
      hasMedicalAllergyWarning: line.menuItem.hasMedicalAllergyWarning,
      allergenTags: line.menuItem.allergenTags,
      courseName: line.orderCourse?.name ?? null,
      courseFired: line.orderCourse ? line.orderCourse.fired : null,
    };
  });

  const firedTimes = active.flatMap((line) =>
    isKitchenLineDone({
      qty: Number(line.qty),
      completedQty: Number(line.completedQty),
      kdsItemStatus: line.kdsItemStatus,
    })
      ? []
      : (line.orderCourse?.firedAt?.getTime() ?? []),
  );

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
    hasAllergy: order.hasAllergy,
    allergyAckAtIso: order.allergyAckAt?.toISOString() ?? null,
    allergyAckByName: order.allergyAckByEmployee?.fullName ?? null,
    kdsStatus: order.kdsStatus,
    claimedByName: order.claimedByEmployee?.fullName ?? null,
    claimedAtIso: order.claimedAt?.toISOString() ?? null,
    prepStartedAtIso: order.prepStartedAt?.toISOString() ?? null,
    readyAtIso: order.readyAt?.toISOString() ?? null,
    deliveredAtIso: order.deliveredAt?.toISOString() ?? null,
    createdAtIso: order.createdAt.toISOString(),
    askedAtIso: new Date(Math.max(order.createdAt.getTime(), ...firedTimes)).toISOString(),
    updatedAtIso: order.updatedAt.toISOString(),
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
  const routing = await loadKitchenRouting(txOrDb, ctx.location.id);
  return serializeKdsTicket(order, routing);
}
