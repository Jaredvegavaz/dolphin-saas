import {
  GoodsReceiptState,
  PrepBatchOrderState,
  PurchaseOrderState,
  RecipeMode,
  StockCountState,
  StockMoveKind,
  StockMoveState,
  StorageZoneUsage,
  TaxZone,
  UomDimension,
  type PrismaClient,
} from "@prisma/client";

export interface InventoryTenantFixtures {
  orgId: string;
  locId: string;
  userId: string;
  menuItemId: string;
  uomId: string;
  itemId: string;
  itemUomAliasId: string;
  branchItemStateId: string;
  zoneId: string;
  vendorZoneId: string;
  stockBalanceId: string;
  wasteReasonId: string;
  stockMoveId: string;
  stockCountSessionId: string;
  stockCountLineId: string;
  recipeId: string;
  recipeLineId: string;
  prepBatchOrderId: string;
  supplierId: string;
  supplierPriceEntryId: string;
  reorderRuleId: string;
  purchaseOrderId: string;
  purchaseOrderLineId: string;
  goodsReceiptId: string;
  goodsReceiptLineId: string;
}

export async function createInventoryFixtures(
  client: PrismaClient,
  tag: string,
): Promise<InventoryTenantFixtures> {
  const org = await client.organization.create({
    data: { name: `Inv Org ${tag}`, slug: `inv-org-${tag}` },
  });
  const loc = await client.location.create({
    data: {
      organizationId: org.id,
      name: `Sucursal ${tag}`,
      slug: `inv-loc-${tag}`,
      taxZone: TaxZone.GENERAL_16,
    },
  });
  const user = await client.user.create({
    data: { name: `Chef ${tag}`, email: `inv-user-${tag}@test.local` },
  });
  const menuItem = await client.menuItem.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      name: `Ceviche ${tag}`,
      sku: `INV-MENU-${tag}`,
      basePriceCents: 21000,
    },
  });
  const uom = await client.unitOfMeasure.create({
    data: {
      organizationId: org.id,
      name: `Gramo ${tag}`,
      symbol: `g-${tag}`,
      dimension: UomDimension.WEIGHT,
    },
  });
  const item = await client.inventoryItem.create({
    data: {
      organizationId: org.id,
      menuItemId: menuItem.id,
      name: `Camarón ${tag}`,
      sku: `INV-ITEM-${tag}`,
      categoryName: "Mariscos",
      stockUomId: uom.id,
      purchaseUomId: uom.id,
    },
  });
  const itemUomAlias = await client.itemUomAlias.create({
    data: {
      organizationId: org.id,
      itemId: item.id,
      uomId: uom.id,
      barcode: `BAR-${tag}`,
      customToStock: "1.00000000",
    },
  });
  const branchItemState = await client.branchItemState.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      itemId: item.id,
      avgUnitCostCents: 35,
      lastCostCents: 35,
      onHandQty: "1000.0000",
    },
  });
  const zone = await client.storageZone.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      name: `Cámara ${tag}`,
      usage: StorageZoneUsage.INTERNAL,
      isDefaultStock: true,
    },
  });
  const vendorZone = await client.storageZone.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      name: `Proveedor ${tag}`,
      usage: StorageZoneUsage.VENDOR,
    },
  });
  const stockBalance = await client.stockBalance.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      zoneId: zone.id,
      itemId: item.id,
      quantity: "1000.0000",
    },
  });
  const wasteReason = await client.wasteReasonTag.create({
    data: { organizationId: org.id, name: `Merma ${tag}` },
  });
  const stockMove = await client.stockMove.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      kind: StockMoveKind.RECEIPT,
      state: StockMoveState.DONE,
      itemId: item.id,
      srcZoneId: vendorZone.id,
      destZoneId: zone.id,
      uomId: uom.id,
      requestedQty: "1000.0000",
      doneQty: "1000.0000",
      stockUomDoneQty: "1000.0000",
      unitCostCents: 35,
      totalValueCents: 35000,
      wasteReasonId: wasteReason.id,
      createdByUserId: user.id,
      doneAt: new Date(),
    },
  });
  const stockCountSession = await client.stockCountSession.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      zoneId: zone.id,
      name: `Conteo ${tag}`,
      state: StockCountState.COUNTING,
      createdByUserId: user.id,
    },
  });
  const stockCountLine = await client.stockCountLine.create({
    data: {
      organizationId: org.id,
      sessionId: stockCountSession.id,
      itemId: item.id,
      zoneId: zone.id,
      theoreticalQty: "1000.0000",
      countedQty: "980.0000",
      countUomId: uom.id,
      diffStockQty: "-20.0000",
      varianceCents: -700,
    },
  });
  const recipe = await client.recipe.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      menuItemId: menuItem.id,
      outputInventoryItemId: item.id,
      name: `Receta ${tag}`,
      mode: RecipeMode.BACKFLUSH_ON_SALE,
      outputUomId: uom.id,
    },
  });
  const recipeLine = await client.recipeLine.create({
    data: {
      organizationId: org.id,
      recipeId: recipe.id,
      componentItemId: item.id,
      netQty: "180.0000",
      yieldPct: "90.0000",
      uomId: uom.id,
    },
  });
  const prepBatchOrder = await client.prepBatchOrder.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      recipeId: recipe.id,
      outputItemId: item.id,
      reference: `PREP-${tag}`,
      state: PrepBatchOrderState.CONFIRMED,
      plannedQty: "500.0000",
      uomId: uom.id,
      srcZoneId: zone.id,
      destZoneId: zone.id,
      createdByUserId: user.id,
    },
  });
  const supplier = await client.supplier.create({
    data: { organizationId: org.id, name: `Proveedor ${tag}` },
  });
  const supplierPriceEntry = await client.supplierPriceEntry.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      supplierId: supplier.id,
      itemId: item.id,
      purchaseUomId: uom.id,
      unitPriceCents: 35,
    },
  });
  const reorderRule = await client.reorderRule.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      itemId: item.id,
      zoneId: zone.id,
      preferredSupplierId: supplier.id,
      orderUomId: uom.id,
      minQty: "500.0000",
      maxQty: "2000.0000",
    },
  });
  const purchaseOrder = await client.purchaseOrder.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      supplierId: supplier.id,
      orderNumber: `PO-${tag}`,
      state: PurchaseOrderState.CONFIRMED,
      subtotalCents: 35000,
      totalCents: 35000,
      createdByUserId: user.id,
    },
  });
  const purchaseOrderLine = await client.purchaseOrderLine.create({
    data: {
      organizationId: org.id,
      purchaseOrderId: purchaseOrder.id,
      itemId: item.id,
      purchaseUomId: uom.id,
      orderedQty: "1000.0000",
      unitPriceCents: 35,
      lineSubtotalCents: 35000,
    },
  });
  const goodsReceipt = await client.goodsReceipt.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      purchaseOrderId: purchaseOrder.id,
      destZoneId: zone.id,
      receiptNumber: `GR-${tag}`,
      state: GoodsReceiptState.POSTED,
      receivedAt: new Date(),
      receivedByUserId: user.id,
    },
  });
  const goodsReceiptLine = await client.goodsReceiptLine.create({
    data: {
      organizationId: org.id,
      goodsReceiptId: goodsReceipt.id,
      purchaseOrderLineId: purchaseOrderLine.id,
      itemId: item.id,
      uomId: uom.id,
      expectedQty: "1000.0000",
      receivedQty: "1000.0000",
      unitCostCents: 35,
    },
  });

  return {
    orgId: org.id,
    locId: loc.id,
    userId: user.id,
    menuItemId: menuItem.id,
    uomId: uom.id,
    itemId: item.id,
    itemUomAliasId: itemUomAlias.id,
    branchItemStateId: branchItemState.id,
    zoneId: zone.id,
    vendorZoneId: vendorZone.id,
    stockBalanceId: stockBalance.id,
    wasteReasonId: wasteReason.id,
    stockMoveId: stockMove.id,
    stockCountSessionId: stockCountSession.id,
    stockCountLineId: stockCountLine.id,
    recipeId: recipe.id,
    recipeLineId: recipeLine.id,
    prepBatchOrderId: prepBatchOrder.id,
    supplierId: supplier.id,
    supplierPriceEntryId: supplierPriceEntry.id,
    reorderRuleId: reorderRule.id,
    purchaseOrderId: purchaseOrder.id,
    purchaseOrderLineId: purchaseOrderLine.id,
    goodsReceiptId: goodsReceipt.id,
    goodsReceiptLineId: goodsReceiptLine.id,
  };
}
