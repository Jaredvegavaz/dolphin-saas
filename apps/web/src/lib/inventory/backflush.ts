import {
  createId,
  StorageZoneUsage,
  withTenantTransaction,
  type TenantContext,
  type TenantTxClient,
} from "@dolphin/db";
import {
  computeAvcoLineCost,
  explodeRecipe,
  toDecimal,
  type InventoryItemCostSpec,
  type RecipeSpec,
} from "@dolphin/domain";
import { toDomainItemSpec, toDomainUom } from "@/schemas/inventory";

export interface PosSaleBackflushResult {
  ok: boolean;
  processedLines: number;
  createdMoves: number;
  skippedReason?: string;
}

/** Why the dishes leave the stock: sold to somebody, or cooked and then thrown away. */
interface DishExit {
  kind: "POS_BACKFLUSH" | "WASTE";
  originType: string;
  originId: string;
  notes: string;
}

const EXIT_ZONES = {
  POS_BACKFLUSH: { usage: StorageZoneUsage.CUSTOMER, name: "Clientes" },
  WASTE: { usage: StorageZoneUsage.WASTE_MERMA, name: "Merma" },
} as const;

async function resolveExitZones(
  tx: TenantTxClient,
  organizationId: string,
  locationId: string,
  kind: DishExit["kind"],
): Promise<{ defaultZoneId: string; exitZoneId: string } | null> {
  const exit = EXIT_ZONES[kind];
  const zones = await tx.storageZone.findMany({
    where: { locationId, isActive: true },
    orderBy: [{ isDefaultStock: "desc" }, { createdAt: "asc" }],
    select: { id: true, usage: true, isDefaultStock: true },
  });
  const defaultInternal =
    zones.find((z) => z.usage === StorageZoneUsage.INTERNAL && z.isDefaultStock) ??
    zones.find((z) => z.usage === StorageZoneUsage.INTERNAL);
  if (!defaultInternal) return null;

  let exitZoneId = zones.find((z) => z.usage === exit.usage)?.id;
  if (!exitZoneId) {
    const existing = await tx.storageZone.findFirst({
      where: { locationId, name: exit.name },
      select: { id: true },
    });
    exitZoneId =
      existing?.id ??
      (
        await tx.storageZone.create({
          data: {
            id: createId(),
            organizationId,
            locationId,
            name: exit.name,
            usage: exit.usage,
            isDefaultStock: false,
            isActive: true,
          },
          select: { id: true },
        })
      ).id;
  }

  return { defaultZoneId: defaultInternal.id, exitZoneId };
}

async function executeBackflushTx(
  tx: TenantTxClient,
  ctx: TenantContext,
  locationId: string,
  orderId: string,
): Promise<PosSaleBackflushResult> {
  const alreadyMoved = await tx.stockMove.count({
    where: {
      locationId,
      kind: "POS_BACKFLUSH",
      originType: "PosOrder",
      originId: orderId,
      state: "DONE",
    },
  });
  if (alreadyMoved > 0) {
    return { ok: true, processedLines: 0, createdMoves: 0, skippedReason: "ALREADY_BACKFLUSHED" };
  }

  const order = await tx.posOrder.findFirst({
    where: { id: orderId, locationId },
    select: {
      id: true,
      orderNumber: true,
      lines: { where: { qty: { gt: 0 } }, select: { id: true, menuItemId: true, qty: true } },
    },
  });
  if (!order || order.lines.length === 0) {
    return { ok: true, processedLines: 0, createdMoves: 0, skippedReason: "ORDER_NOT_FOUND_OR_EMPTY" };
  }

  return takeDishesFromStock(tx, ctx, locationId, order.lines, {
    kind: "POS_BACKFLUSH",
    originType: "PosOrder",
    originId: order.id,
    notes: `Venta ${order.orderNumber}`,
  });
}

/** Takes out the ingredients of the recipes, or the item itself when it is sold as it comes. */
async function takeDishesFromStock(
  tx: TenantTxClient,
  ctx: TenantContext,
  locationId: string,
  dishes: readonly { menuItemId: string; qty: { toString(): string } }[],
  exit: DishExit,
): Promise<PosSaleBackflushResult> {
  const zones = await resolveExitZones(tx, ctx.organizationId, locationId, exit.kind);
  if (!zones) {
    return { ok: true, processedLines: 0, createdMoves: 0, skippedReason: "NO_INTERNAL_ZONE" };
  }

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
      include: { outputUom: true, lines: { orderBy: { sortOrder: "asc" }, include: { uom: true } } },
    }),
  ]);

  const itemsById = new Map<string, InventoryItemCostSpec>();
  const itemRowsById = new Map(rawItems.map((it) => [it.id, it]));
  const directByMenuId = new Map<string, (typeof rawItems)[number]>();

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
    if (item.menuItemId && item.trackInventory) {
      directByMenuId.set(item.menuItemId, item);
    }
  }

  const recipesByKey = new Map<string, RecipeSpec>();
  for (const recipe of rawRecipes) {
    const lines = recipe.lines.map((line) => ({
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
        lines,
      });
    }
    if (recipe.menuItemId && recipe.mode === "BACKFLUSH_ON_SALE") {
      const menuKey = `menu:${recipe.menuItemId}`;
      recipesByKey.set(menuKey, {
        id: recipe.id,
        itemId: menuKey,
        yieldQty: recipe.outputQty.toString(),
        yieldUom,
        batchYieldPct: recipe.batchYieldPct.toString(),
        isStockedPrep: false,
        lines,
      });
    }
  }

  const aggregated = new Map<string, ReturnType<typeof toDecimal>>();
  const addQty = (itemId: string, qty: ReturnType<typeof toDecimal>) => {
    if (qty.lte(0)) return;
    aggregated.set(itemId, (aggregated.get(itemId) ?? toDecimal(0)).plus(qty));
  };

  let processedLines = 0;
  for (const line of dishes) {
    const qtyStr = line.qty.toString();
    const menuKey = `menu:${line.menuItemId}`;
    if (recipesByKey.has(menuKey)) {
      try {
        const exploded = explodeRecipe({
          rootItemId: menuKey,
          qty: qtyStr,
          mode: "POS_BACKFLUSH",
          recipesByItemId: recipesByKey,
          itemsById,
        });
        for (const ing of exploded.ingredients) addQty(ing.itemId, ing.grossQty);
        processedLines += 1;
      } catch (err) {
        console.error("[inventory.backflush] recipe explosion skipped:", err);
      }
      continue;
    }
    const directItem = directByMenuId.get(line.menuItemId);
    if (directItem) {
      addQty(directItem.id, toDecimal(qtyStr));
      processedLines += 1;
    }
  }

  if (aggregated.size === 0) {
    return { ok: true, processedLines, createdMoves: 0, skippedReason: "NO_ACTIVE_RECIPES" };
  }

  const now = new Date();
  let createdMoves = 0;
  for (const [itemId, qty] of aggregated.entries()) {
    const item = itemRowsById.get(itemId);
    if (!item || !item.trackInventory) continue;
    const roundedQty = qty.toDecimalPlaces(4);
    if (roundedQty.lte(0)) continue;

    const branchState = item.branchStates[0];
    const avgUnitCostCents = branchState?.avgUnitCostCents ?? 0;
    const totalValueCents = computeAvcoLineCost(
      roundedQty,
      avgUnitCostCents,
      branchState?.avgCostSubCents ?? 0,
    ).totalCostCents;
    const qtyStr = roundedQty.toFixed(4);

    await tx.stockMove.create({
      data: {
        id: createId(),
        organizationId: ctx.organizationId,
        locationId,
        kind: exit.kind,
        state: "DONE",
        itemId: item.id,
        srcZoneId: zones.defaultZoneId,
        destZoneId: zones.exitZoneId,
        uomId: item.stockUomId,
        requestedQty: qtyStr,
        doneQty: qtyStr,
        stockUomDoneQty: qtyStr,
        unitCostCents: avgUnitCostCents,
        totalValueCents,
        originType: exit.originType,
        originId: exit.originId,
        notes: exit.notes,
        doneAt: now,
        createdByUserId: ctx.userId ?? null,
      },
    });

    const bal = await tx.stockBalance.findFirst({
      where: { zoneId: zones.defaultZoneId, itemId: item.id },
      select: { id: true, quantity: true },
    });
    if (bal) {
      await tx.stockBalance.update({
        where: { id: bal.id },
        data: { quantity: toDecimal(bal.quantity.toString()).minus(roundedQty).toFixed(4) },
      });
    } else {
      await tx.stockBalance.create({
        data: {
          id: createId(),
          organizationId: ctx.organizationId,
          locationId,
          zoneId: zones.defaultZoneId,
          itemId: item.id,
          quantity: roundedQty.neg().toFixed(4),
          reservedQty: "0.0000",
        },
      });
    }

    if (branchState) {
      await tx.branchItemState.update({
        where: { id: branchState.id },
        data: { onHandQty: toDecimal(branchState.onHandQty.toString()).minus(roundedQty).toFixed(4) },
      });
    } else {
      await tx.branchItemState.create({
        data: {
          id: createId(),
          organizationId: ctx.organizationId,
          locationId,
          itemId: item.id,
          avgUnitCostCents: 0,
          avgCostSubCents: 0,
          lastCostCents: 0,
          onHandQty: roundedQty.neg().toFixed(4),
          reservedQty: "0.0000",
          incomingQty: "0.0000",
        },
      });
    }
    createdMoves += 1;
  }

  return { ok: true, processedLines, createdMoves };
}

/** Non-blocking POS sale backflush helper allowing negative stock without blocking checkout. */
export async function runPosSaleBackflush(
  ctx: TenantContext,
  orderId: string,
  options?: { db?: TenantTxClient },
): Promise<PosSaleBackflushResult> {
  const locationId = ctx.locationId?.trim();
  if (!locationId || !orderId.trim()) {
    return { ok: false, processedLines: 0, createdMoves: 0, skippedReason: "MISSING_CONTEXT" };
  }
  try {
    if (options?.db) return await executeBackflushTx(options.db, ctx, locationId, orderId);
    return await withTenantTransaction(ctx, async (tx) => executeBackflushTx(tx, ctx, locationId, orderId));
  } catch (error) {
    console.error("[inventory.backflush] non-blocking failure:", error);
    return { ok: false, processedLines: 0, createdMoves: 0, skippedReason: "BACKFLUSH_ERROR" };
  }
}

/** Dishes that were cooked and then cancelled: nobody paid them, but their ingredients are gone. */
export async function recordCookedDishWaste(
  ctx: TenantContext,
  input: {
    orderId: string;
    dishes: readonly { menuItemId: string; qty: number }[];
    notes: string;
  },
): Promise<void> {
  const locationId = ctx.locationId?.trim();
  const dishes = input.dishes.filter((dish) => dish.qty > 0);
  if (!locationId || dishes.length === 0) return;
  try {
    await withTenantTransaction(ctx, (tx) =>
      takeDishesFromStock(tx, ctx, locationId, dishes, {
        kind: "WASTE",
        originType: "PosOrderVoid",
        originId: input.orderId,
        notes: input.notes,
      }),
    );
  } catch (error) {
    // The cancellation is already saved; a stock problem must not undo it.
    console.error("[inventory.backflush] waste of cancelled dishes failed:", error);
  }
}
