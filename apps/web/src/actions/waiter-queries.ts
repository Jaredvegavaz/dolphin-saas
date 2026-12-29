"use server";

import { getTenantDb } from "@dolphin/db";
import type { FloorPlanFloorDto, PosOrderDetailDto } from "@/components/pos/types";
import type {
  WaiterActionResult,
  WaiterBootstrapDto,
  WaiterKitchenMessageDto,
  WaiterPermissionsDto,
  WaiterReadyOrderDto,
  WaiterSnapshotDto,
  WaiterTableDto,
} from "@/components/meseros/types";
import { loadOrderAllowance } from "@/lib/manager-approval";
import type { OrderAllowanceDto } from "@/lib/order-controls";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import { hasEffectivePosPermission } from "./pos-engine";
import {
  formatModifiersText,
  loadOrderDetailDto,
  parseModifiersJson,
} from "./pos-order-serializer";
import { getPosWorkspaceBootstrap } from "./pos-queries";

function buildWaiterPermissions(
  ctx: TenantSessionContext,
  allowance: OrderAllowanceDto,
): WaiterPermissionsDto {
  return {
    canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
    canSettlePayments: hasEffectivePosPermission(ctx, "canSettlePayments"),
    canAccessKitchenOnly: hasEffectivePosPermission(ctx, "canAccessKitchenOnly"),
    allowance,
  };
}

export async function getWaiterSnapshotData(): Promise<WaiterSnapshotDto> {
  // Exposed as a server action by the file's "use server": never trust a
  // caller-supplied context. Re-derive it from the signed session so one
  // restaurant cannot read another's data by forging the argument.
  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);

  const [allowance, floors, tables, draftOrders, readyOrdersRaw, kitchenMessagesRaw] =
    await Promise.all([
      loadOrderAllowance(db, ctx),
      db.restaurantFloor.findMany({
        where: { locationId: ctx.location.id, isActive: true },
        orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
      }),
      db.restaurantTable.findMany({
        where: { locationId: ctx.location.id, isActive: true },
        orderBy: [{ tableNumber: "asc" }, { createdAt: "asc" }],
      }),
      db.posOrder.findMany({
        where: {
          locationId: ctx.location.id,
          state: "DRAFT",
          tableId: { not: null },
          splitParentOrderId: null,
        },
        orderBy: { createdAt: "asc" },
        include: {
          operatorEmployee: { select: { fullName: true } },
          lines: {
            where: { comboParentLineId: null },
            include: { prepLines: { select: { deltaQty: true } } },
          },
        },
      }),
      db.posOrder.findMany({
        where: {
          locationId: ctx.location.id,
          state: { in: ["DRAFT", "PAID"] },
          kdsStatus: "READY",
        },
        orderBy: [{ readyAt: "asc" }, { createdAt: "asc" }],
        take: 40,
        include: {
          table: { select: { name: true } },
          operatorEmployee: { select: { fullName: true } },
          claimedByEmployee: { select: { fullName: true } },
          lines: {
            where: {
              comboParentLineId: null,
              qty: { gt: 0 },
              kdsItemStatus: { not: "CANCELLED" },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      db.kitchenMessage.findMany({
        where: { locationId: ctx.location.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

  const tableNameById = new Map(tables.map((t) => [t.id, t.name]));
  const mergedCountByParentId = new Map<string, number>();
  for (const tbl of tables) {
    if (tbl.parentTableId) {
      mergedCountByParentId.set(
        tbl.parentTableId,
        (mergedCountByParentId.get(tbl.parentTableId) ?? 0) + 1,
      );
    }
  }

  const orderByTableId = new Map<string, (typeof draftOrders)[number]>();
  for (const order of draftOrders) {
    if (order.tableId && !orderByTableId.has(order.tableId)) {
      orderByTableId.set(order.tableId, order);
    }
  }

  const floorDtos: FloorPlanFloorDto[] = floors.map((fl) => ({
    id: fl.id,
    name: fl.name,
    sequence: fl.sequence,
    width: 960,
    height: 640,
  }));

  const tableDtos: WaiterTableDto[] = tables.map((tbl) => {
    const activeOrder = orderByTableId.get(tbl.id) ?? null;
    let unsentDeltaCount = 0;
    let readyItemsCount = 0;

    if (activeOrder) {
      for (const line of activeOrder.lines) {
        const sent = line.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0);
        if (Math.abs(Number(line.qty) - sent) >= 0.0001) {
          unsentDeltaCount += 1;
        }
        if (line.kdsItemStatus === "READY" && Number(line.qty) > 0) {
          readyItemsCount += 1;
        }
      }
    }

    const status = tbl.parentTableId
      ? "MERGED"
      : activeOrder
        ? activeOrder.billRequested
          ? "BILL_REQUESTED"
          : "OCCUPIED"
        : "FREE";

    // Dishes finished by one kitchen are not announced until the whole order is ready. The
    // exception is a round that was already ready when a new one was sent.
    const hasReadyItems = Boolean(
      activeOrder &&
        (activeOrder.kdsStatus === "READY" ||
          (activeOrder.readyAt && !activeOrder.deliveredAt && readyItemsCount > 0)),
    );

    return {
      id: tbl.id,
      floorId: tbl.floorId,
      name: tbl.name,
      tableNumber: tbl.tableNumber,
      seats: tbl.seats,
      parentTableId: tbl.parentTableId,
      parentTableName: tbl.parentTableId ? (tableNameById.get(tbl.parentTableId) ?? null) : null,
      status,
      mergedChildCount: mergedCountByParentId.get(tbl.id) ?? 0,
      activeOrderId: activeOrder?.id ?? null,
      activeOrderNumber: activeOrder?.orderNumber ?? null,
      guestCount: activeOrder?.guestCount ?? 0,
      activeTotalCents: activeOrder?.totalCents ?? 0,
      billRequested: activeOrder?.billRequested ?? false,
      openedAtIso: activeOrder?.createdAt.toISOString() ?? null,
      kdsStatus: activeOrder?.kdsStatus ?? null,
      readyItemsCount:
        activeOrder?.kdsStatus === "READY" && readyItemsCount === 0
          ? activeOrder.lines.filter((l) => Number(l.qty) > 0 && l.kdsItemStatus !== "CANCELLED")
              .length
          : readyItemsCount,
      readyAtIso: activeOrder?.readyAt?.toISOString() ?? null,
      hasReadyItems,
      hasAllergy: activeOrder?.hasAllergy ?? false,
      unsentDeltaCount,
      waiterName: activeOrder?.operatorEmployee?.fullName ?? null,
    };
  });

  const readyOrders: WaiterReadyOrderDto[] = readyOrdersRaw.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    dailyFolio: order.dailyFolio,
    ticketCode: order.ticketCode,
    serviceType: order.serviceType,
    tableId: order.tableId,
    tableName: order.table?.name ?? null,
    operatorName: order.operatorEmployee?.fullName ?? null,
    guestCount: order.guestCount,
    readyAtIso: order.readyAt?.toISOString() ?? order.updatedAt.toISOString(),
    claimedAtIso: order.claimedAt?.toISOString() ?? null,
    claimedByName: order.claimedByEmployee?.fullName ?? null,
    hasAllergy: order.hasAllergy,
    kdsStatus: order.kdsStatus,
    items: order.lines.map((line) => ({
      id: line.id,
      productNameSnapshot: line.productNameSnapshot,
      qty: Number(line.qty),
      modifiersText: formatModifiersText(parseModifiersJson(line.modifiersSnapshotJson)),
      kitchenNote: line.kitchenNote,
      kdsItemStatus: line.kdsItemStatus,
    })),
  }));

  const kitchenMessages: WaiterKitchenMessageDto[] = kitchenMessagesRaw.map((msg) => ({
    id: msg.id,
    orderId: msg.orderId,
    tableName: msg.tableName,
    message: msg.message,
    status: msg.status,
    sentByName: msg.sentByName,
    createdAtIso: msg.createdAt.toISOString(),
    dismissedAtIso: msg.dismissedAt?.toISOString() ?? null,
  }));

  return {
    floors: floorDtos,
    tables: tableDtos,
    readyOrders,
    kitchenMessages,
    operator: ctx.operator
      ? {
          employeeId: ctx.operator.employeeId,
          fullName: ctx.operator.fullName,
          posRole: ctx.operator.posRole,
          badgeCode: ctx.operator.badgeCode,
        }
      : null,
    userName: ctx.user.name,
    permissions: buildWaiterPermissions(ctx, allowance),
    serverTimeIso: new Date().toISOString(),
  };
}

export async function getWaiterBootstrap(
  options?: { tableId?: string; orderId?: string },
): Promise<WaiterBootstrapDto> {
  // Exposed as a server action by the file's "use server": never trust a
  // caller-supplied context. Re-derive it from the signed session so one
  // restaurant cannot read another's data by forging the argument.
  const ctx = await requireTenantContext();
  const [snapshot, posBootstrap] = await Promise.all([
    getWaiterSnapshotData(),
    getPosWorkspaceBootstrap(ctx, options),
  ]);

  return {
    ...snapshot,
    locationId: posBootstrap.locationId,
    locationName: posBootstrap.locationName,
    timezone: posBootstrap.timezone,
    taxZone: posBootstrap.taxZone,
    categories: posBootstrap.categories,
    items: posBootstrap.items,
    courseTemplates: posBootstrap.courseTemplates,
    activeOrder: posBootstrap.activeOrder,
  };
}

export async function fetchWaiterSnapshotAction(): Promise<
  WaiterActionResult<WaiterSnapshotDto>
> {
  try {
    const snapshot = await getWaiterSnapshotData();
    return { ok: true, data: snapshot };
  } catch {
    return { ok: false, error: "No pudimos actualizar el estado de mesas y cocina" };
  }
}

export async function fetchWaiterOrderDetailAction(
  orderId: string,
): Promise<WaiterActionResult<{ order: PosOrderDetailDto }>> {
  const cleanId = orderId.trim();
  if (!cleanId) {
    return { ok: false, error: "Falta el pedido" };
  }
  const ctx = await requireTenantContext();
  if (!hasEffectivePosPermission(ctx, "canTakeOrders")) {
    return { ok: false, error: "No tienes permisos para consultar este pedido" };
  }
  const db = getTenantDb(ctx.tenantCtx);
  const dto = await loadOrderDetailDto(db, ctx, cleanId);
  if (!dto) {
    return { ok: false, error: "Pedido no encontrado en esta sucursal" };
  }
  return { ok: true, data: { order: dto } };
}
