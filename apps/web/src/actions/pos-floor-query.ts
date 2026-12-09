import { getTenantDb } from "@dolphin/db";
import type {
  FloorPlanBootstrap,
  FloorPlanFloorDto,
  FloorPlanTableDto,
} from "@/components/pos/types";
import type { TenantSessionContext } from "@/lib/session";
import { hasEffectivePosPermission } from "./pos-engine";

function parseFloorDimensions(layoutConfig: unknown): { width: number; height: number } {
  if (layoutConfig && typeof layoutConfig === "object" && !Array.isArray(layoutConfig)) {
    const obj = layoutConfig as Record<string, unknown>;
    const w = typeof obj.width === "number" && obj.width >= 400 ? obj.width : 960;
    const h = typeof obj.height === "number" && obj.height >= 300 ? obj.height : 640;
    return { width: w, height: h };
  }
  return { width: 960, height: 640 };
}

export async function getFloorPlanBootstrap(
  ctx: TenantSessionContext,
): Promise<FloorPlanBootstrap> {
  const db = getTenantDb(ctx.tenantCtx);

  const [floors, tables, draftOrders] = await Promise.all([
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
        lines: { include: { prepLines: { select: { deltaQty: true } } } },
      },
    }),
  ]);

  const tableNameById = new Map(tables.map((t) => [t.id, t.name]));
  const mergedCountByParentId = new Map<string, number>();
  for (const table of tables) {
    if (table.parentTableId) {
      mergedCountByParentId.set(
        table.parentTableId,
        (mergedCountByParentId.get(table.parentTableId) ?? 0) + 1,
      );
    }
  }

  const orderByTableId = new Map<string, (typeof draftOrders)[number]>();
  for (const order of draftOrders) {
    if (order.tableId && !orderByTableId.has(order.tableId)) {
      orderByTableId.set(order.tableId, order);
    }
  }

  const floorDtos: FloorPlanFloorDto[] = floors.map((fl) => {
    const dims = parseFloorDimensions(fl.layoutConfig);
    return {
      id: fl.id,
      name: fl.name,
      sequence: fl.sequence,
      width: dims.width,
      height: dims.height,
    };
  });

  const tableDtos: FloorPlanTableDto[] = tables.map((tbl) => {
    const activeOrder = orderByTableId.get(tbl.id) ?? null;
    let unsentDeltaCount = 0;
    if (activeOrder) {
      for (const line of activeOrder.lines) {
        const sent = line.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0);
        if (Math.abs(Number(line.qty) - sent) >= 0.0001) {
          unsentDeltaCount += 1;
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

    return {
      id: tbl.id,
      floorId: tbl.floorId,
      name: tbl.name,
      tableNumber: tbl.tableNumber,
      seats: tbl.seats,
      parentTableId: tbl.parentTableId,
      parentTableName: tbl.parentTableId ? (tableNameById.get(tbl.parentTableId) ?? null) : null,
      posX: tbl.posX,
      posY: tbl.posY,
      width: tbl.width,
      height: tbl.height,
      shape: tbl.shape === "circle" ? "circle" : "rect",
      status,
      mergedChildCount: mergedCountByParentId.get(tbl.id) ?? 0,
      activeOrderId: activeOrder?.id ?? null,
      activeOrderNumber: activeOrder?.orderNumber ?? null,
      guestCount: activeOrder?.guestCount ?? 0,
      activeTotalCents: activeOrder?.totalCents ?? 0,
      billRequested: activeOrder?.billRequested ?? false,
      openedAtIso: activeOrder?.createdAt.toISOString() ?? null,
      unsentDeltaCount,
      hasAllergy: activeOrder?.hasAllergy ?? false,
    };
  });

  return {
    locationId: ctx.location.id,
    locationName: ctx.location.name,
    timezone: ctx.location.timezone,
    taxZone: ctx.location.taxZone,
    floors: floorDtos,
    tables: tableDtos,
    permissions: {
      canManageLayout: hasEffectivePosPermission(ctx, "canManageCatalog"),
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
    },
  };
}
