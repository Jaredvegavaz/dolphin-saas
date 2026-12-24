import {
  getTenantDb,
  StockCountState,
  StorageZoneUsage,
  withTenantTransaction,
} from "@dolphin/db";
import { toDecimal } from "@dolphin/domain";
import {
  canManageInventoryContext,
  canOperateInventoryFloorContext,
  ensureBranchInventoryBootstrap,
} from "@/actions/inventory-shared";
import type { TenantSessionContext } from "@/lib/session";
import { computeLiveStockValuationCents } from "@/schemas/inventory";
import { displayRecipeName } from "./recipe-name";
import type { InventoryWorkspaceData } from "./types";

export async function loadInventoryWorkspaceData(
  ctx: TenantSessionContext,
): Promise<InventoryWorkspaceData> {
  const db = getTenantDb(ctx.tenantCtx);

  const [uomCount, internalZoneCount, wasteTagCount] = await Promise.all([
    db.unitOfMeasure.count(),
    db.storageZone.count({
      where: { locationId: ctx.location.id, usage: StorageZoneUsage.INTERNAL },
    }),
    db.wasteReasonTag.count(),
  ]);

  if (uomCount === 0 || internalZoneCount === 0 || wasteTagCount === 0) {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await ensureBranchInventoryBootstrap(tx, ctx);
    });
  }

  const [
    rawUoms,
    rawZones,
    rawWasteReasons,
    rawItems,
    rawMoves,
    rawCounts,
    rawMenuItems,
    rawRecipes,
    rawBatches,
  ] = await Promise.all([
    db.unitOfMeasure.findMany({
      where: { isActive: true },
      orderBy: [{ dimension: "asc" }, { absoluteFactor: "asc" }, { name: "asc" }],
    }),
    db.storageZone.findMany({
      where: { locationId: ctx.location.id, usage: StorageZoneUsage.INTERNAL, isActive: true },
      orderBy: [{ isDefaultStock: "desc" }, { createdAt: "asc" }],
    }),
    db.wasteReasonTag.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.inventoryItem.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: {
        menuItem: { select: { id: true, name: true } },
        stockUom: { select: { id: true, symbol: true } },
        purchaseUom: { select: { id: true, symbol: true } },
        uomAliases: {
          include: { uom: { select: { id: true, symbol: true, name: true, dimension: true } } },
        },
        branchStates: { where: { locationId: ctx.location.id } },
        stockBalances: {
          where: { locationId: ctx.location.id, zone: { usage: StorageZoneUsage.INTERNAL } },
          include: { zone: { select: { id: true, name: true } } },
        },
        reorderRules: {
          where: { locationId: ctx.location.id, isActive: true },
          include: { zone: { select: { id: true, name: true } } },
        },
      },
    }),
    db.stockMove.findMany({
      where: { locationId: ctx.location.id, state: "DONE" },
      orderBy: [{ doneAt: "desc" }, { createdAt: "desc" }],
      take: 120,
      include: {
        item: { select: { id: true, name: true, sku: true, stockUom: { select: { symbol: true } } } },
        srcZone: { select: { id: true, name: true, usage: true } },
        destZone: { select: { id: true, name: true, usage: true } },
        uom: { select: { id: true, symbol: true } },
        wasteReason: { select: { id: true, name: true } },
        createdByUser: { select: { name: true } },
      },
    }),
    db.stockCountSession.findMany({
      where: { locationId: ctx.location.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        zone: { select: { name: true } },
        createdByUser: { select: { name: true } },
        approvedByUser: { select: { name: true } },
        lines: {
          orderBy: [{ zone: { name: "asc" } }, { item: { name: "asc" } }],
          include: {
            item: { select: { id: true, name: true, sku: true, stockUomId: true, stockUom: { select: { symbol: true } } } },
            zone: { select: { id: true, name: true } },
            countUom: { select: { id: true, symbol: true } },
          },
        },
      },
    }),
    db.menuItem.findMany({
      where: { isActive: true },
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      select: { id: true, name: true, sku: true, basePriceCents: true, category: { select: { name: true } } },
    }),
    db.recipe.findMany({
      where: { isActive: true, OR: [{ locationId: null }, { locationId: ctx.location.id }] },
      orderBy: { name: "asc" },
      include: {
        menuItem: { select: { id: true, name: true, basePriceCents: true } },
        outputInventoryItem: { select: { id: true, name: true } },
        outputUom: { select: { id: true, symbol: true } },
        lines: {
          orderBy: { sortOrder: "asc" },
          include: {
            componentItem: { select: { id: true, name: true } },
            uom: { select: { id: true, symbol: true } },
          },
        },
      },
    }),
    db.prepBatchOrder.findMany({
      where: { locationId: ctx.location.id },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        recipe: { select: { name: true } },
        outputItem: { select: { name: true } },
        uom: { select: { symbol: true } },
        srcZone: { select: { name: true } },
        destZone: { select: { name: true } },
        createdByUser: { select: { name: true } },
      },
    }),
  ]);

  return {
    branchName: ctx.location.name,
    branchTimezone: ctx.location.timezone,
    canManageInventory: canManageInventoryContext(ctx),
    canOperateFloor: canOperateInventoryFloorContext(ctx),
    uoms: rawUoms.map((u) => ({
      id: u.id,
      name: u.name,
      symbol: u.symbol,
      dimension: u.dimension,
      absoluteFactor: u.absoluteFactor.toString(),
      roundingScale: u.roundingScale,
    })),
    internalZones: rawZones.map((z) => ({
      id: z.id,
      name: z.name,
      usage: z.usage,
      isDefaultStock: z.isDefaultStock,
    })),
    wasteReasons: rawWasteReasons.map((w) => ({
      id: w.id,
      name: w.name,
      sortOrder: w.sortOrder,
    })),
    items: rawItems.map((it) => {
      const state = it.branchStates[0];
      const onHandQty = state ? state.onHandQty.toString() : "0.0000";
      const avgUnitCostCents = state?.avgUnitCostCents ?? 0;
      const avgCostSubCents = state?.avgCostSubCents ?? 0;
      const onHandDec = toDecimal(onHandQty);
      const totalMin = it.reorderRules.reduce(
        (sum, r) => sum.plus(toDecimal(r.minQty.toString())),
        toDecimal(0),
      );
      const isNegativeStock = onHandDec.lt(0);
      const isLowStock =
        isNegativeStock || (it.reorderRules.length > 0 && onHandDec.lt(totalMin));

      return {
        id: it.id,
        name: it.name,
        sku: it.sku,
        barcode: it.barcode,
        categoryName: it.categoryName,
        menuItemId: it.menuItemId,
        menuItemName: it.menuItem?.name ?? null,
        isIngredient: it.isIngredient,
        isPrepBatch: it.isPrepBatch,
        isPurchasable: it.isPurchasable,
        trackInventory: it.trackInventory,
        isActive: it.isActive,
        stockUomId: it.stockUomId,
        stockUomSymbol: it.stockUom.symbol,
        purchaseUomId: it.purchaseUomId,
        purchaseUomSymbol: it.purchaseUom.symbol,
        avgUnitCostCents,
        avgCostSubCents,
        lastCostCents: state?.lastCostCents ?? 0,
        onHandQty,
        reservedQty: state ? state.reservedQty.toString() : "0.0000",
        incomingQty: state ? state.incomingQty.toString() : "0.0000",
        valuationCents: computeLiveStockValuationCents(onHandQty, avgUnitCostCents, avgCostSubCents),
        isLowStock,
        isNegativeStock,
        aliases: it.uomAliases.map((a) => ({
          id: a.id,
          uomId: a.uomId,
          uomSymbol: a.uom.symbol,
          uomName: a.uom.name,
          uomDimension: a.uom.dimension,
          customToStock: a.customToStock?.toString() ?? "1",
          barcode: a.barcode,
        })),
        balances: it.stockBalances.map((b) => ({
          zoneId: b.zoneId,
          zoneName: b.zone.name,
          quantity: b.quantity.toString(),
          reservedQty: b.reservedQty.toString(),
          lastCountedAt: b.lastCountedAt ? b.lastCountedAt.toISOString() : null,
        })),
        reorderRules: it.reorderRules.map((r) => ({
          id: r.id,
          zoneId: r.zoneId,
          zoneName: r.zone.name,
          minQty: r.minQty.toString(),
          maxQty: r.maxQty.toString(),
          safetyDays: r.safetyDays,
        })),
      };
    }),
    stockMoves: rawMoves.map((m) => ({
      id: m.id,
      kind: m.kind,
      state: m.state,
      itemId: m.itemId,
      itemName: m.item.name,
      itemSku: m.item.sku,
      srcZoneId: m.srcZoneId,
      srcZoneName: m.srcZone.name,
      srcZoneUsage: m.srcZone.usage,
      destZoneId: m.destZoneId,
      destZoneName: m.destZone.name,
      destZoneUsage: m.destZone.usage,
      uomId: m.uomId,
      uomSymbol: m.uom.symbol,
      requestedQty: m.requestedQty.toString(),
      doneQty: m.doneQty.toString(),
      stockUomDoneQty: m.stockUomDoneQty.toString(),
      stockUomSymbol: m.item.stockUom.symbol,
      unitCostCents: m.unitCostCents,
      totalValueCents: m.totalValueCents,
      originType: m.originType,
      originId: m.originId,
      wasteReasonId: m.wasteReasonId,
      wasteReasonName: m.wasteReason?.name ?? null,
      notes: m.notes,
      doneAt: m.doneAt ? m.doneAt.toISOString() : null,
      createdByName: m.createdByUser?.name ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
    stockCounts: rawCounts.map((s) => {
      const hideTheoretical =
        s.blindMode && (s.state === StockCountState.DRAFT || s.state === StockCountState.COUNTING);
      return {
        id: s.id,
        name: s.name,
        state: s.state,
        blindMode: s.blindMode,
        zoneId: s.zoneId,
        zoneName: s.zone?.name ?? null,
        snapshotAt: s.snapshotAt.toISOString(),
        postedAt: s.postedAt ? s.postedAt.toISOString() : null,
        createdByName: s.createdByUser.name,
        approvedByName: s.approvedByUser?.name ?? null,
        createdAt: s.createdAt.toISOString(),
        lines: s.lines.map((l) => ({
          id: l.id,
          itemId: l.itemId,
          itemName: l.item.name,
          itemSku: l.item.sku,
          stockUomId: l.item.stockUomId,
          stockUomSymbol: l.item.stockUom.symbol,
          zoneId: l.zoneId,
          zoneName: l.zone.name,
          theoreticalQty: hideTheoretical ? null : l.theoreticalQty.toString(),
          countedQty: l.countedQty !== null ? l.countedQty.toString() : null,
          countUomId: l.countUomId,
          countUomSymbol: l.countUom.symbol,
          diffStockQty: hideTheoretical ? null : l.diffStockQty.toString(),
          varianceCents: hideTheoretical ? null : l.varianceCents,
        })),
      };
    }),
    menuItems: rawMenuItems.map((m) => ({
      id: m.id,
      name: m.name,
      sku: m.sku,
      basePriceCents: m.basePriceCents,
      categoryName: m.category?.name ?? null,
    })),
    recipes: rawRecipes.map((r) => ({
      id: r.id,
      // Recipes saved with the old default name still carry this prefix.
      name: displayRecipeName(r.name),
      mode: r.mode,
      menuItemId: r.menuItemId,
      menuItemName: r.menuItem?.name ?? null,
      menuItemPriceCents: r.menuItem?.basePriceCents ?? null,
      outputInventoryItemId: r.outputInventoryItemId,
      outputInventoryItemName: r.outputInventoryItem?.name ?? null,
      outputQty: r.outputQty.toString(),
      outputUomId: r.outputUomId,
      outputUomSymbol: r.outputUom.symbol,
      batchYieldPct: r.batchYieldPct.toString(),
      prepMinutes: r.prepMinutes,
      notes: r.notes,
      isActive: r.isActive,
      lines: r.lines.map((l) => ({
        id: l.id,
        componentItemId: l.componentItemId,
        componentItemName: l.componentItem.name,
        netQty: l.netQty.toString(),
        yieldPct: l.yieldPct.toString(),
        uomId: l.uomId,
        uomSymbol: l.uom.symbol,
        isOptional: l.isOptional,
        sortOrder: l.sortOrder,
      })),
    })),
    prepBatches: rawBatches.map((b) => ({
      id: b.id,
      reference: b.reference,
      state: b.state,
      recipeId: b.recipeId,
      recipeName: displayRecipeName(b.recipe.name),
      outputItemId: b.outputItemId,
      outputItemName: b.outputItem.name,
      plannedQty: b.plannedQty.toString(),
      producedQty: b.producedQty.toString(),
      uomId: b.uomId,
      uomSymbol: b.uom.symbol,
      srcZoneId: b.srcZoneId,
      srcZoneName: b.srcZone.name,
      destZoneId: b.destZoneId,
      destZoneName: b.destZone.name,
      totalInputCents: b.totalInputCents,
      unitOutputCents: b.unitOutputCents,
      finishedAt: b.finishedAt ? b.finishedAt.toISOString() : null,
      createdByName: b.createdByUser.name,
      createdAt: b.createdAt.toISOString(),
    })),
  };
}
