import { revalidatePath } from "next/cache";
import {
  createId,
  hasMemberPermission,
  hasPosPermission,
  Prisma,
  type TenantTxClient,
} from "@dolphin/db";
import {
  toDecimal,
  type InventoryItemCostSpec,
  type RecipeSpec,
} from "@dolphin/domain";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import { toDomainItemSpec, toDomainUom } from "@/schemas/inventory";

export { ensureBranchInventoryBootstrap, type BranchZoneSet } from "./inventory-bootstrap";

export type InventoryActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function canManageInventoryContext(ctx: TenantSessionContext): boolean {
  if (hasMemberPermission(ctx.memberRole, "canManageCatalog")) return true;
  return Boolean(
    ctx.operator && hasPosPermission(ctx.operator.posRole, "canManageCatalog"),
  );
}

export function canOperateInventoryFloorContext(ctx: TenantSessionContext): boolean {
  if (
    canManageInventoryContext(ctx) ||
    ctx.memberRole === "cashier" ||
    ctx.memberRole === "kitchen"
  ) {
    return true;
  }
  return Boolean(
    ctx.operator &&
      (ctx.operator.posRole === "MANAGER" ||
        ctx.operator.posRole === "CASHIER" ||
        ctx.operator.posRole === "KITCHEN"),
  );
}

export async function authorizeInventoryAction(
  mode: "manage" | "operate",
  deniedMessage?: string,
): Promise<{ ok: true; ctx: TenantSessionContext } | { ok: false; error: string }> {
  const ctx = await requireTenantContext();
  const allowed =
    mode === "manage"
      ? canManageInventoryContext(ctx)
      : canOperateInventoryFloorContext(ctx);
  if (!allowed) {
    return {
      ok: false,
      error:
        deniedMessage ??
        (mode === "manage"
          ? "Solo gerentes o propietarios pueden realizar esta acción de inventario"
          : "No tienes permisos para operar movimientos de inventario"),
    };
  }
  return { ok: true, ctx };
}

export async function applyStockDelta(
  tx: TenantTxClient,
  params: {
    organizationId: string;
    locationId: string;
    zoneId: string;
    itemId: string;
    deltaStockQty: string;
    lastCountedAt?: Date;
  },
): Promise<void> {
  const delta = toDecimal(params.deltaStockQty);
  const existingBalance = await tx.stockBalance.findFirst({
    where: { zoneId: params.zoneId, itemId: params.itemId },
    select: { id: true, quantity: true },
  });

  if (!delta.isZero()) {
    if (existingBalance) {
      await tx.stockBalance.update({
        where: { id: existingBalance.id },
        data: {
          quantity: toDecimal(existingBalance.quantity.toString()).plus(delta).toFixed(4),
          ...(params.lastCountedAt ? { lastCountedAt: params.lastCountedAt } : {}),
        },
      });
    } else {
      await tx.stockBalance.create({
        data: {
          id: createId(),
          organizationId: params.organizationId,
          locationId: params.locationId,
          zoneId: params.zoneId,
          itemId: params.itemId,
          quantity: delta.toFixed(4),
          reservedQty: "0.0000",
          lastCountedAt: params.lastCountedAt ?? null,
        },
      });
    }

    const existingState = await tx.branchItemState.findFirst({
      where: { locationId: params.locationId, itemId: params.itemId },
      select: { id: true, onHandQty: true },
    });

    if (existingState) {
      await tx.branchItemState.update({
        where: { id: existingState.id },
        data: { onHandQty: toDecimal(existingState.onHandQty.toString()).plus(delta).toFixed(4) },
      });
    } else {
      await tx.branchItemState.create({
        data: {
          id: createId(),
          organizationId: params.organizationId,
          locationId: params.locationId,
          itemId: params.itemId,
          avgUnitCostCents: 0,
          avgCostSubCents: 0,
          lastCostCents: 0,
          onHandQty: delta.toFixed(4),
          reservedQty: "0.0000",
          incomingQty: "0.0000",
        },
      });
    }
    return;
  }

  if (params.lastCountedAt && existingBalance) {
    await tx.stockBalance.update({
      where: { id: existingBalance.id },
      data: { lastCountedAt: params.lastCountedAt },
    });
  }
}

export async function loadTxDomainMaps(
  tx: TenantTxClient,
  locationId: string,
): Promise<{
  itemsById: Map<string, InventoryItemCostSpec>;
  recipesByKey: Map<string, RecipeSpec>;
  itemRowsById: Map<
    string,
    {
      id: string;
      name: string;
      stockUomId: string;
      isPrepBatch: boolean;
      trackInventory: boolean;
      avgUnitCostCents: number;
      avgCostSubCents: number;
      onHandQty: string;
    }
  >;
}> {
  const [rawItems, rawRecipes] = await Promise.all([
    tx.inventoryItem.findMany({
      where: { isActive: true },
      include: {
        stockUom: true,
        uomAliases: { include: { uom: true } },
        branchStates: { where: { locationId } },
      },
    }),
    tx.recipe.findMany({
      where: { isActive: true, OR: [{ locationId: null }, { locationId }] },
      orderBy: [{ locationId: "asc" }, { updatedAt: "desc" }],
      include: {
        outputUom: true,
        lines: { orderBy: { sortOrder: "asc" }, include: { uom: true } },
      },
    }),
  ]);

  const itemsById = new Map<string, InventoryItemCostSpec>();
  const itemRowsById = new Map<
    string,
    {
      id: string;
      name: string;
      stockUomId: string;
      isPrepBatch: boolean;
      trackInventory: boolean;
      avgUnitCostCents: number;
      avgCostSubCents: number;
      onHandQty: string;
    }
  >();

  for (const item of rawItems) {
    const state = item.branchStates[0];
    itemsById.set(
      item.id,
      toDomainItemSpec({
        id: item.id,
        name: item.name,
        trackInventory: item.trackInventory,
        stockUom: item.stockUom,
        aliases: item.uomAliases,
        avgUnitCostCents: state?.avgUnitCostCents ?? 0,
        avgCostSubCents: state?.avgCostSubCents ?? 0,
      }),
    );
    itemRowsById.set(item.id, {
      id: item.id,
      name: item.name,
      stockUomId: item.stockUomId,
      isPrepBatch: item.isPrepBatch,
      trackInventory: item.trackInventory,
      avgUnitCostCents: state?.avgUnitCostCents ?? 0,
      avgCostSubCents: state?.avgCostSubCents ?? 0,
      onHandQty: state?.onHandQty.toString() ?? "0.0000",
    });
  }

  const recipesByKey = new Map<string, RecipeSpec>();
  for (const recipe of rawRecipes) {
    const specLines = recipe.lines.map((line) => ({
      id: line.id,
      itemId: line.componentItemId,
      netQty: line.netQty.toString(),
      yieldPct: line.yieldPct.toString(),
      uom: toDomainUom(line.uom),
      includeInBackflush: true,
      includeInCosting: true,
    }));
    const yieldUom = toDomainUom(recipe.outputUom);
    if (recipe.outputInventoryItemId) {
      const outputItem = itemRowsById.get(recipe.outputInventoryItemId);
      recipesByKey.set(recipe.outputInventoryItemId, {
        id: recipe.id,
        itemId: recipe.outputInventoryItemId,
        yieldQty: recipe.outputQty.toString(),
        yieldUom,
        batchYieldPct: recipe.batchYieldPct.toString(),
        isStockedPrep: outputItem?.isPrepBatch ?? false,
        lines: specLines,
      });
    }
    if (recipe.menuItemId && recipe.mode === "BACKFLUSH_ON_SALE") {
      const key = `menu:${recipe.menuItemId}`;
      recipesByKey.set(key, {
        id: recipe.id,
        itemId: key,
        yieldQty: recipe.outputQty.toString(),
        yieldUom,
        batchYieldPct: recipe.batchYieldPct.toString(),
        isStockedPrep: false,
        lines: specLines,
      });
    }
  }

  return { itemsById, recipesByKey, itemRowsById };
}

export async function writeInventoryAuditLog(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      actorUserId: ctx.actorUserId,
      actorEmployeeId: ctx.operator?.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? {},
    },
  });
}

export function revalidateInventoryPaths(): void {
  revalidatePath("/app/inventario");
  revalidatePath("/app/menu");
  revalidatePath("/app");
}

export function isPrismaUniqueError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}
