import {
  getTenantDb,
  hasMemberPermission,
  hasPosPermission,
  PermissionDeniedError,
  type Prisma,
} from "@dolphin/db";
import {
  getEffectivePrepTimeMinutes,
  getTodayDateString,
  getZonedDateRange,
} from "@dolphin/domain";
import type {
  KdsBoardBootstrap,
  KdsHistoryEventDto,
  KdsKitchenMessageDto,
  KdsStationDto,
} from "@/components/cocina/types";
import { loadKitchenCrew } from "@/lib/kitchen-crew";
import { loadKitchenRouting } from "@/lib/kitchen-routing";
import type { TenantSessionContext } from "@/lib/session";
import {
  computeKdsShiftStats,
  type KdsShiftSummarySample,
} from "@/schemas/kds";
import {
  kdsOrderSelect,
  serializeKdsTicket,
  summarizeEventPayload,
} from "./kds-serializer";

export function canAccessKds(ctx: TenantSessionContext): boolean {
  if (ctx.operator) {
    return (
      ctx.operator.posRole === "KITCHEN" || ctx.operator.posRole === "MANAGER"
    );
  }
  return (
    ctx.memberRole === "kitchen" ||
    ctx.memberRole === "manager" ||
    ctx.memberRole === "owner" ||
    ctx.memberRole === "admin"
  );
}

/** Managers move dishes between cooks. An open PIN decides, even on the owner's own tablet. */
export function canAssignDishes(ctx: TenantSessionContext): boolean {
  return ctx.operator
    ? hasPosPermission(ctx.operator.posRole, "canManageCatalog")
    : hasMemberPermission(ctx.memberRole, "canManageCatalog");
}

export function assertCanOperateKds(ctx: TenantSessionContext): void {
  if (!canAccessKds(ctx)) {
    throw new PermissionDeniedError(
      ctx.operator?.posRole ?? ctx.memberRole,
      "canAccessKitchenOnly",
    );
  }
}

const FORGOTTEN_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Orders the kitchen board shows: sent to prepare and not yet delivered. One that was paid and
 * nobody marked as delivered leaves after a day, so it does not hide today's orders.
 */
export function kdsActiveOrderWhere(locationId: string) {
  return {
    locationId,
    state: { not: "CANCELLED" },
    isRefund: false,
    kdsStatus: { in: ["PENDING", "IN_PREP", "READY"] },
    kitchenOnPaper: false,
    lines: { some: { qty: { gt: 0 } } },
    AND: [
      {
        OR: [
          { state: "DRAFT" },
          { createdAt: { gte: new Date(Date.now() - FORGOTTEN_AFTER_MS) } },
        ],
      },
    ],
    OR: [
      { kdsStatus: { in: ["IN_PREP", "READY"] } },
      { prepOrders: { some: {} } },
      { courses: { some: { fired: true } } },
      { state: { in: ["PAID", "POSTED"] } },
      { source: { in: ["MOBILE_QR", "STOREFRONT", "DELIVERY_APP"] } },
    ],
  } satisfies Prisma.PosOrderWhereInput;
}

export async function getKdsBoardBootstrap(
  ctx: TenantSessionContext,
): Promise<KdsBoardBootstrap> {
  const db = getTenantDb(ctx.tenantCtx);
  const todayStr = getTodayDateString(ctx.location.timezone);
  const { start: todayStart } = getZonedDateRange(
    todayStr,
    ctx.location.timezone,
  );

  const [routing, activeOrders, completedTodayOrders, rawMessages] =
    await Promise.all([
      loadKitchenRouting(db, ctx.location.id),
      db.posOrder.findMany({
        where: kdsActiveOrderWhere(ctx.location.id),
        // The newest ones: past the limit, what must never be missing is what just came in.
        orderBy: [{ createdAt: "desc" }],
        take: 120,
        select: kdsOrderSelect,
      }),
      db.posOrder.findMany({
        where: {
          locationId: ctx.location.id,
          state: { not: "CANCELLED" },
          isRefund: false,
          kdsStatus: { in: ["READY", "DELIVERED"] },
          updatedAt: { gte: todayStart },
        },
        select: {
          kdsStatus: true,
          createdAt: true,
          prepStartedAt: true,
          readyAt: true,
          lines: {
            select: {
              productNameSnapshot: true,
              menuItem: {
                select: {
                  prepTimeMinutes: true,
                  category: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      db.kitchenMessage.findMany({
        where: { locationId: ctx.location.id, status: "ACTIVE" },
        orderBy: [{ createdAt: "desc" }],
        take: 12,
        select: {
          id: true,
          orderId: true,
          tableName: true,
          message: true,
          sentByName: true,
          createdAt: true,
        },
      }),
    ]);

  const stations: KdsStationDto[] = routing.stations
    .filter((station) => station.usesScreen)
    .map(({ id, name, workMode }) => ({ id, name, workMode }));
  const crew = stations.some((station) => station.workMode !== "TEAM")
    ? await loadKitchenCrew(db, ctx.location.id)
    : [];

  const tickets = activeOrders.toReversed().map((order) => serializeKdsTicket(order, routing));

  const shiftSamples: KdsShiftSummarySample[] = completedTodayOrders.map(
    (order) => {
      const targetMinutes =
        order.lines.length > 0
          ? Math.max(
              1,
              ...order.lines.map((line) =>
                getEffectivePrepTimeMinutes(
                  line.productNameSnapshot,
                  line.menuItem.category?.name ?? null,
                  line.menuItem.prepTimeMinutes,
                ),
              ),
            )
          : 8;

      return {
        kdsStatus: order.kdsStatus,
        createdAtIso: order.createdAt.toISOString(),
        prepStartedAtIso: order.prepStartedAt?.toISOString() ?? null,
        readyAtIso: order.readyAt?.toISOString() ?? null,
        targetMinutes,
      };
    },
  );

  const messages: KdsKitchenMessageDto[] = rawMessages.map((msg) => ({
    id: msg.id,
    orderId: msg.orderId,
    tableName: msg.tableName,
    message: msg.message,
    sentByName: msg.sentByName,
    createdAtIso: msg.createdAt.toISOString(),
  }));

  return {
    organizationId: ctx.organization.id,
    locationId: ctx.location.id,
    locationName: ctx.location.name,
    timezone: ctx.location.timezone,
    memberRole: ctx.memberRole,
    operator: ctx.operator,
    canOperate: canAccessKds(ctx),
    canAssignDishes: canAssignDishes(ctx),
    stations,
    isPaperOnly: routing.stations.length > 0 && stations.length === 0,
    crew,
    tickets,
    messages,
    shiftSummary: computeKdsShiftStats(shiftSamples),
    serverNowIso: new Date().toISOString(),
  };
}

export async function getKdsHistoryEvents(
  ctx: TenantSessionContext,
  hoursBack = 24,
  limit = 100,
): Promise<KdsHistoryEventDto[]> {
  const db = getTenantDb(ctx.tenantCtx);
  const since = new Date(Date.now() - hoursBack * 60 * 60 * 1000);

  const events = await db.orderKdsEvent.findMany({
    where: {
      locationId: ctx.location.id,
      createdAt: { gte: since },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      orderId: true,
      eventType: true,
      stationName: true,
      payloadJson: true,
      createdAt: true,
      actorEmployee: { select: { fullName: true } },
      actorUser: { select: { name: true } },
      order: {
        select: {
          orderNumber: true,
          dailyFolio: true,
          ticketCode: true,
          customerName: true,
          kdsStatus: true,
          table: { select: { name: true } },
        },
      },
    },
  });

  return events.map((ev) => ({
    id: ev.id,
    orderId: ev.orderId,
    orderNumber: ev.order.orderNumber,
    dailyFolio: ev.order.dailyFolio,
    ticketCode: ev.order.ticketCode,
    tableName: ev.order.table?.name ?? null,
    customerName: ev.order.customerName,
    kdsStatus: ev.order.kdsStatus,
    eventType: ev.eventType,
    actorName: ev.actorEmployee?.fullName ?? ev.actorUser?.name ?? null,
    stationName: ev.stationName,
    payloadSummary: summarizeEventPayload(ev.payloadJson),
    createdAtIso: ev.createdAt.toISOString(),
  }));
}
