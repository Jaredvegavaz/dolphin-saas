import {
  getTenantDb,
  StockMoveKind,
  StockMoveState,
  StorageZoneUsage,
} from "@dolphin/db";
import type {
  PurchaseOrderDto,
  PurchasingItemOptionDto,
  PurchasingUomDto,
  PurchasingWorkspaceData,
  SupplierDto,
} from "@/components/purchasing/types";
import type { TenantSessionContext } from "@/lib/session";
import {
  buildReorderGroupsAndSummary,
  isUomConvertibleForItem,
} from "./purchasing-reorder-query";
import {
  canManagePurchasingContext,
  canReceiveGoodsContext,
} from "./purchasing-shared";

const MAX_LOOKBACK_DAYS = 90;

export async function loadPurchasingWorkspaceData(
  ctx: TenantSessionContext,
): Promise<PurchasingWorkspaceData> {
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;
  const now = new Date();
  const earliestWindow = new Date(
    now.getTime() - MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
  );

  const [
    rawSuppliers,
    rawItems,
    rawUoms,
    rawZones,
    rawRules,
    rawOrders,
    recentMoves,
  ] = await Promise.all([
    db.supplier.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: {
        priceEntries: {
          include: {
            item: {
              select: {
                id: true,
                name: true,
                sku: true,
                stockUom: { select: { symbol: true } },
              },
            },
            purchaseUom: { select: { id: true, symbol: true } },
            location: { select: { id: true, name: true } },
          },
          orderBy: [{ priority: "asc" }, { minQty: "asc" }],
        },
      },
    }),
    db.inventoryItem.findMany({
      where: { isActive: true, isPurchasable: true },
      orderBy: [{ categoryName: "asc" }, { name: "asc" }],
      include: {
        stockUom: true,
        purchaseUom: true,
        uomAliases: { include: { uom: true } },
        branchStates: { where: { locationId }, take: 1 },
      },
    }),
    db.unitOfMeasure.findMany({
      where: { isActive: true },
      orderBy: [{ dimension: "asc" }, { absoluteFactor: "asc" }],
    }),
    db.storageZone.findMany({
      where: {
        locationId,
        usage: StorageZoneUsage.INTERNAL,
        isActive: true,
      },
      orderBy: [{ isDefaultStock: "desc" }, { name: "asc" }],
    }),
    db.reorderRule.findMany({
      where: { locationId, isActive: true },
      include: {
        zone: { select: { id: true, name: true } },
        preferredSupplier: true,
        orderUom: true,
        item: {
          include: {
            stockUom: true,
            purchaseUom: true,
            uomAliases: { include: { uom: true } },
            branchStates: { where: { locationId }, take: 1 },
            supplierPrices: {
              where: { OR: [{ locationId }, { locationId: null }] },
              include: { supplier: true, purchaseUom: true },
              orderBy: [{ priority: "asc" }, { unitPriceCents: "asc" }],
            },
          },
        },
      },
    }),
    db.purchaseOrder.findMany({
      where: { locationId },
      orderBy: [{ createdAt: "desc" }],
      take: 150,
      include: {
        supplier: {
          select: { id: true, name: true, phone: true, email: true },
        },
        createdByUser: { select: { name: true } },
        lines: {
          orderBy: [{ createdAt: "asc" }],
          include: {
            item: {
              select: {
                id: true,
                name: true,
                sku: true,
                stockUom: { select: { symbol: true } },
              },
            },
            purchaseUom: { select: { id: true, symbol: true } },
          },
        },
        goodsReceipts: {
          orderBy: [{ createdAt: "desc" }],
          include: {
            destZone: { select: { name: true } },
            receivedByUser: { select: { name: true } },
            _count: { select: { lines: true } },
          },
        },
      },
    }),
    db.stockMove.findMany({
      where: {
        locationId,
        state: StockMoveState.DONE,
        kind: {
          in: [
            StockMoveKind.POS_BACKFLUSH,
            StockMoveKind.PREP_CONSUME,
            StockMoveKind.WASTE,
          ],
        },
        doneAt: { gte: earliestWindow },
      },
      select: {
        itemId: true,
        stockUomDoneQty: true,
        doneAt: true,
      },
    }),
  ]);

  const uoms: PurchasingUomDto[] = rawUoms.map((u) => ({
    id: u.id,
    name: u.name,
    symbol: u.symbol,
    dimension: u.dimension,
    absoluteFactor: u.absoluteFactor.toString(),
  }));

  const items: PurchasingItemOptionDto[] = rawItems.map((item) => {
    const state = item.branchStates[0];
    const convertibleUomIds = rawUoms
      .filter((u) => isUomConvertibleForItem(u, item.stockUom, item.uomAliases))
      .map((u) => u.id);

    return {
      id: item.id,
      name: item.name,
      sku: item.sku,
      categoryName: item.categoryName,
      stockUom: {
        id: item.stockUom.id,
        name: item.stockUom.name,
        symbol: item.stockUom.symbol,
        dimension: item.stockUom.dimension,
        absoluteFactor: item.stockUom.absoluteFactor.toString(),
      },
      purchaseUom: {
        id: item.purchaseUom.id,
        name: item.purchaseUom.name,
        symbol: item.purchaseUom.symbol,
        dimension: item.purchaseUom.dimension,
        absoluteFactor: item.purchaseUom.absoluteFactor.toString(),
      },
      avgUnitCostCents: state?.avgUnitCostCents ?? 0,
      lastCostCents: state?.lastCostCents ?? 0,
      onHandQty: state ? Number(state.onHandQty.toString()) : 0,
      incomingQty: state ? Number(state.incomingQty.toString()) : 0,
      convertibleUomIds,
    };
  });

  const poCountBySupplier = new Map<string, number>();
  const purchaseOrders: PurchaseOrderDto[] = rawOrders.map((po) => {
    poCountBySupplier.set(
      po.supplierId,
      (poCountBySupplier.get(po.supplierId) ?? 0) + 1,
    );
    return {
      id: po.id,
      orderNumber: po.orderNumber,
      supplierId: po.supplierId,
      supplierName: po.supplier.name,
      supplierPhone: po.supplier.phone,
      supplierEmail: po.supplier.email,
      vendorRef: po.vendorRef,
      state: po.state,
      expectedAt: po.expectedAt ? po.expectedAt.toISOString() : null,
      sentAt: po.sentAt ? po.sentAt.toISOString() : null,
      confirmedAt: po.confirmedAt ? po.confirmedAt.toISOString() : null,
      subtotalCents: po.subtotalCents,
      taxCents: po.taxCents,
      totalCents: po.totalCents,
      notes: po.notes,
      createdByName: po.createdByUser.name,
      createdAt: po.createdAt.toISOString(),
      lines: po.lines.map((line) => {
        const orderedQty = Number(line.orderedQty.toString());
        const receivedQty = Number(line.receivedQty.toString());
        return {
          id: line.id,
          itemId: line.itemId,
          itemName: line.item.name,
          itemSku: line.item.sku,
          stockUomSymbol: line.item.stockUom.symbol,
          purchaseUomId: line.purchaseUom.id,
          purchaseUomSymbol: line.purchaseUom.symbol,
          orderedQty,
          receivedQty,
          remainingQty: Math.max(0, Number((orderedQty - receivedQty).toFixed(4))),
          unitPriceCents: line.unitPriceCents,
          taxRateBps: line.taxRateBps,
          lineSubtotalCents: line.lineSubtotalCents,
        };
      }),
      goodsReceipts: po.goodsReceipts.map((gr) => ({
        id: gr.id,
        receiptNumber: gr.receiptNumber,
        deliveryNoteRef: gr.deliveryNoteRef,
        destZoneName: gr.destZone.name,
        receivedAt: (gr.receivedAt ?? gr.createdAt).toISOString(),
        receivedByName: gr.receivedByUser.name,
        lineCount: gr._count.lines,
      })),
    };
  });

  const suppliers: SupplierDto[] = rawSuppliers.map((sup) => ({
    id: sup.id,
    name: sup.name,
    taxId: sup.taxId,
    email: sup.email,
    phone: sup.phone,
    paymentDays: sup.paymentDays,
    leadDays: sup.leadDays,
    notes: sup.notes,
    isActive: sup.isActive,
    poCount: poCountBySupplier.get(sup.id) ?? 0,
    priceEntries: sup.priceEntries.map((pe) => ({
      id: pe.id,
      supplierId: pe.supplierId,
      itemId: pe.itemId,
      itemName: pe.item.name,
      itemSku: pe.item.sku,
      stockUomSymbol: pe.item.stockUom.symbol,
      purchaseUomId: pe.purchaseUom.id,
      purchaseUomSymbol: pe.purchaseUom.symbol,
      locationId: pe.locationId,
      locationName: pe.location?.name ?? null,
      vendorSku: pe.vendorSku,
      minQty: Number(pe.minQty.toString()),
      unitPriceCents: pe.unitPriceCents,
      leadDays: pe.leadDays,
      priority: pe.priority,
    })),
  }));

  const { reorderGroups, reorderSummary } = buildReorderGroupsAndSummary(
    rawRules,
    recentMoves,
    locationId,
    now,
  );

  return {
    activeLocation: {
      id: ctx.location.id,
      name: ctx.location.name,
      timezone: ctx.location.timezone,
    },
    canManagePurchasing: canManagePurchasingContext(ctx),
    canReceiveGoods: canReceiveGoodsContext(ctx),
    uoms,
    internalZones: rawZones.map((z) => ({
      id: z.id,
      name: z.name,
      usage: z.usage,
      isDefaultStock: z.isDefaultStock,
    })),
    items,
    suppliers,
    reorderGroups,
    reorderSummary,
    purchaseOrders,
  };
}
