import { createId, type TenantTxClient } from "@dolphin/db";
import {
  bufferToBase64,
  buildKitchenTicket,
  generateEscPosBuffer,
  type KitchenTicketItem,
} from "@dolphin/printing";
import { formatModifiersText, parseModifiersJson } from "@/actions/pos-order-serializer";
import type { TenantSessionContext } from "@/lib/session";
import { recordDishEvents } from "./dish-events";
import { assignFreeDishes } from "./kitchen-assignment";
import { selectKitchenLines } from "./kitchen-lines";
import {
  isPaperOnlyDish,
  loadKitchenRouting,
  resolveKitchenStationId,
  type KitchenPrinterTarget,
  type KitchenRouting,
} from "./kitchen-routing";
import { fireCoursesOnSend } from "./order-courses";
import { lockOrder } from "./order-locks";

export interface KitchenDispatchScope {
  organizationId: string;
  organizationName: string;
  locationId: string;
  timezone: string;
  /** Printed as who sent the order. */
  senderName: string;
  senderEmployeeId: string | null;
  /** Missing when the customer ordered by themselves. */
  senderUserId?: string | null;
}

export interface KitchenDispatchLine {
  orderLineId: string;
  name: string;
  /** Negative when the kitchen must stop preparing it. */
  deltaQty: number;
  modifiersText: string | null;
  note: string | null;
}

export interface KitchenDispatchInput {
  orderId: string;
  dailyFolio: number;
  serviceType: string;
  tableName: string | null;
  lines: readonly KitchenDispatchLine[];
  /** RECALL only prints: those dishes were already sent. */
  ticketKind: "PREP" | "DELTA" | "RECALL";
  courseName?: string | null;
  roundNumber: number;
  allergyAlerts: string[];
  orderKitchenNote: string | null;
  /** Makes a repeated request recognizable; it goes on the first kitchen's record. */
  prepUuid?: string;
}

interface StationBucket {
  stationName: string;
  prints: boolean;
  printer: KitchenPrinterTarget | null;
  items: KitchenTicketItem[];
  lines: KitchenDispatchLine[];
}

interface DispatchPlan {
  routing: KitchenRouting;
  buckets: StationBucket[];
  /** What is really cooked: a combo is replaced by its dishes. */
  dishes: { orderLineId: string; deltaQty: number }[];
}

const ORDER_TYPE_BY_SERVICE: Record<string, "PICKUP" | "DELIVERY"> = {
  TAKEOUT: "PICKUP",
  DELIVERY: "DELIVERY",
};

export function kitchenScopeFromSession(ctx: TenantSessionContext): KitchenDispatchScope {
  return {
    organizationId: ctx.organization.id,
    organizationName: ctx.organization.name,
    locationId: ctx.location.id,
    timezone: ctx.location.timezone,
    senderName: ctx.operator?.fullName ?? ctx.user.name,
    senderEmployeeId: ctx.operator?.employeeId ?? null,
    senderUserId: ctx.actorUserId,
  };
}

function toTicketItem(line: Omit<KitchenDispatchLine, "orderLineId">): KitchenTicketItem {
  return {
    quantity: Math.abs(line.deltaQty),
    name: line.name,
    action: line.deltaQty < 0 ? "CANCEL" : "ADD",
    selectedModifiers: line.modifiersText
      ? line.modifiersText.split(", ").map((name) => ({ name }))
      : undefined,
    notes: line.note,
  };
}

async function groupByStation(
  tx: TenantTxClient,
  scope: KitchenDispatchScope,
  lines: readonly KitchenDispatchLine[],
): Promise<DispatchPlan> {
  const routing = await loadKitchenRouting(tx, scope.locationId);
  const lineIds = lines.map((line) => line.orderLineId);
  const dishSelect = {
    id: true,
    comboParentLineId: true,
    menuItemId: true,
    productNameSnapshot: true,
    modifiersSnapshotJson: true,
    kitchenNote: true,
    orderCourse: { select: { name: true, fired: true } },
    menuItem: { select: { categoryId: true } },
  } as const;
  const rows = await tx.posOrderLine.findMany({
    where: { OR: [{ id: { in: lineIds } }, { comboParentLineId: { in: lineIds } }] },
    orderBy: { createdAt: "asc" },
    select: dishSelect,
  });

  const buckets = new Map<string, StationBucket>();
  const bucketFor = (row: (typeof rows)[number] | undefined): StationBucket => {
    const stationId = row
      ? resolveKitchenStationId(routing, {
          menuItemId: row.menuItemId,
          categoryId: row.menuItem.categoryId,
        })
      : null;
    const station = routing.stations.find((candidate) => candidate.id === stationId);
    const key = station?.id ?? "unassigned";
    const existing = buckets.get(key);
    if (existing) return existing;
    const bucket: StationBucket = {
      stationName: station?.name ?? routing.fallbackPrinter?.name ?? "Cocina",
      prints: (station ? station.printer : routing.fallbackPrinter) !== null,
      printer: station ? station.printer : routing.fallbackPrinter,
      items: [],
      lines: [],
    };
    buckets.set(key, bucket);
    return bucket;
  };

  // A cook who only has the paper has to know what not to start yet.
  const waitNote = (row: (typeof rows)[number] | undefined, deltaQty: number) =>
    deltaQty > 0 && row?.orderCourse?.fired === false
      ? `ESPERA: ${row.orderCourse.name}, no empezar`
      : null;

  const dishes: DispatchPlan["dishes"] = [];
  for (const line of lines) {
    const comboDishes = rows.filter((row) => row.comboParentLineId === line.orderLineId);
    if (comboDishes.length === 0) {
      const row = rows.find((candidate) => candidate.id === line.orderLineId);
      const bucket = bucketFor(row);
      bucket.lines.push(line);
      const note = [waitNote(row, line.deltaQty), line.note].filter(Boolean).join(" · ");
      bucket.items.push(toTicketItem({ ...line, note: note || null }));
      dishes.push({ orderLineId: line.orderLineId, deltaQty: line.deltaQty });
      continue;
    }
    // The combo is recorded once; each of its dishes is printed in its own kitchen.
    bucketFor(comboDishes[0]).lines.push(line);
    for (const dish of comboDishes) {
      dishes.push({ orderLineId: dish.id, deltaQty: line.deltaQty });
      bucketFor(dish).items.push(
        toTicketItem({
          name: dish.productNameSnapshot,
          deltaQty: line.deltaQty,
          modifiersText: formatModifiersText(parseModifiersJson(dish.modifiersSnapshotJson)),
          note: [waitNote(dish, line.deltaQty), line.name, line.note, dish.kitchenNote]
            .filter(Boolean)
            .join(" · "),
        }),
      );
    }
  }
  return { routing, buckets: [...buckets.values()], dishes };
}

/** Records what was sent and prints one ticket per kitchen. The only way an order reaches them. */
export async function dispatchToKitchens(
  tx: TenantTxClient,
  scope: KitchenDispatchScope,
  input: KitchenDispatchInput,
): Promise<void> {
  if (input.lines.length === 0) return;
  await lockOrder(tx, input.orderId);
  if (input.ticketKind !== "RECALL") {
    const added = input.lines.filter((line) => line.deltaQty > 0);
    await fireCoursesOnSend(tx, input.orderId, added.map((line) => line.orderLineId));
  }
  const { routing, buckets, dishes } = await groupByStation(tx, scope, input.lines);
  let nextPrepUuid = input.prepUuid;

  for (const bucket of buckets) {
    if (input.ticketKind !== "RECALL" && bucket.lines.length > 0) {
      const prepOrder = await tx.prepOrder.create({
        data: {
          id: createId(),
          organizationId: scope.organizationId,
          locationId: scope.locationId,
          orderId: input.orderId,
          uuid: nextPrepUuid ?? createId(),
          stationName: bucket.stationName,
          sentByEmployeeId: scope.senderEmployeeId,
        },
      });
      nextPrepUuid = undefined;
      await tx.prepLine.createMany({
        data: bucket.lines.map((line) => ({
          id: createId(),
          organizationId: scope.organizationId,
          prepOrderId: prepOrder.id,
          orderLineId: line.orderLineId,
          uuid: createId(),
          productNameSnapshot: line.name,
          deltaQty: line.deltaQty,
          modifiersText: line.modifiersText,
          note: line.note,
          isCancellation: line.deltaQty < 0,
        })),
      });
    }
    if (bucket.prints) await printKitchenTicket(tx, scope, input, bucket);
  }

  if (input.ticketKind !== "RECALL") {
    const author = {
      organizationId: scope.organizationId,
      locationId: scope.locationId,
      employeeId: scope.senderEmployeeId,
      userId: scope.senderUserId ?? null,
    };
    const cancelled = dishes.map((dish) => ({ ...dish, qty: -dish.deltaQty }));
    await recordDishEvents(tx, author, "CANCELLED", cancelled, { routing });
    const sent = dishes.map((dish) => ({ ...dish, qty: dish.deltaQty }));
    await recordDishEvents(tx, author, "SENT", sent, { routing });
  }

  for (const { orderLineId } of input.lines.filter((line) => line.deltaQty < 0)) {
    // Otherwise a cancelled unit would count as cooked if the dish is ordered again.
    await tx.$executeRaw`
      UPDATE "PosOrderLine" 
      SET "completedQty" = LEAST("completedQty", "qty"),
          "deliveredQty" = LEAST("deliveredQty", "qty")
      WHERE "id" = ${orderLineId} OR "comboParentLineId" = ${orderLineId}`;
  }

  const addedIds = input.lines.filter((line) => line.deltaQty > 0).map((line) => line.orderLineId);
  if (input.ticketKind !== "RECALL" && addedIds.length > 0) {
    // More units of a dish that was already finished: it is pending again.
    await tx.posOrderLine.updateMany({
      where: {
        OR: [{ id: { in: addedIds } }, { comboParentLineId: { in: addedIds } }],
        kdsItemStatus: { in: ["READY", "DELIVERED"] },
      },
      data: { kdsItemStatus: "IN_PREP", takenByEmployeeId: null },
    });
    await assignFreeDishes(tx, scope, {
      orderId: input.orderId,
      lineIds: dishes.filter((dish) => dish.deltaQty > 0).map((dish) => dish.orderLineId),
      routing,
    });
  }
  await settlePaperDishes(tx, routing, input.orderId);
}

/**
 * Kitchens that only use paper never tap "ready": their dishes count as done for the screens, so a
 * mixed order is announced when the last screen finishes, and an all-paper order skips them. Orders
 * the customer follows online stay on screen, because somebody has to tell them it is ready.
 */
async function settlePaperDishes(
  tx: TenantTxClient,
  routing: KitchenRouting,
  orderId: string,
): Promise<void> {
  const order = await tx.posOrder.findFirst({
    where: { id: orderId },
    select: { source: true, kitchenOnPaper: true },
  });
  if (!order) return;
  const isFollowedOnline = order.source === "STOREFRONT" || order.source === "DELIVERY_APP";
  const sent = await tx.posOrderLine.findMany({
    where: {
      orderId,
      qty: { gt: 0 },
      kdsItemStatus: { not: "CANCELLED" },
      OR: [{ prepLines: { some: {} } }, { comboParentLine: { prepLines: { some: {} } } }],
    },
    select: {
      id: true,
      comboParentLineId: true,
      menuItemId: true,
      qty: true,
      menuItem: { select: { categoryId: true } },
    },
  });
  const dishes = selectKitchenLines(sent);
  const onPaper = isFollowedOnline
    ? []
    : dishes.filter((dish) =>
        isPaperOnlyDish(routing, {
          menuItemId: dish.menuItemId,
          categoryId: dish.menuItem.categoryId,
        }),
      );
  for (const dish of onPaper) {
    await tx.posOrderLine.update({ where: { id: dish.id }, data: { completedQty: dish.qty } });
  }
  const kitchenOnPaper = dishes.length > 0 && onPaper.length === dishes.length;
  if (kitchenOnPaper !== order.kitchenOnPaper) {
    await tx.posOrder.update({ where: { id: orderId }, data: { kitchenOnPaper } });
  }
}

async function printKitchenTicket(
  tx: TenantTxClient,
  scope: KitchenDispatchScope,
  input: KitchenDispatchInput,
  bucket: StationBucket,
): Promise<void> {
  const onlyCancels = bucket.items.every((item) => item.action === "CANCEL");
  const formatted = buildKitchenTicket(
    {
      businessName: scope.organizationName,
      stationName: bucket.stationName,
      courseName: input.courseName ?? null,
      ticketKind: onlyCancels ? "CANCELLATION" : input.ticketKind,
      folio: input.dailyFolio,
      roundNumber: input.roundNumber,
      tableNumber: input.tableName,
      orderType: ORDER_TYPE_BY_SERVICE[input.serviceType] ?? "DINE_IN",
      waiterName: scope.senderName,
      createdAt: new Date(),
      timeZone: scope.timezone,
      allergyAlerts: input.allergyAlerts,
      notes: input.orderKitchenNote,
      items: bucket.items,
    },
    bucket.printer?.paperSize === "MM_58" ? "58mm" : "80mm",
  );
  const escpos = generateEscPosBuffer({
    text: formatted.text,
    cut: true,
    openCashDrawer: false,
  });
  await tx.printJob.create({
    data: {
      id: createId(),
      organizationId: scope.organizationId,
      locationId: scope.locationId,
      printerId: bucket.printer?.id ?? null,
      orderId: input.orderId,
      jobType: "KITCHEN_DELTA",
      status: "PENDING",
      payloadText: formatted.text,
      escposBase64: bufferToBase64(escpos),
    },
  });
}
