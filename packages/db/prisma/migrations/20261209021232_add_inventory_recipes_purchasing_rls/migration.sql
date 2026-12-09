-- CreateEnum
CREATE TYPE "UomDimension" AS ENUM ('UNIT', 'WEIGHT', 'VOLUME');

-- CreateEnum
CREATE TYPE "StorageZoneUsage" AS ENUM ('INTERNAL', 'VENDOR', 'CUSTOMER', 'INVENTORY_LOSS', 'WASTE_MERMA', 'PRODUCTION', 'TRANSIT');

-- CreateEnum
CREATE TYPE "StockMoveKind" AS ENUM ('RECEIPT', 'POS_BACKFLUSH', 'POS_RETURN', 'PREP_CONSUME', 'PREP_PRODUCE', 'COUNT_ADJUST', 'WASTE', 'TRANSFER');

-- CreateEnum
CREATE TYPE "StockMoveState" AS ENUM ('DRAFT', 'CONFIRMED', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RecipeMode" AS ENUM ('BACKFLUSH_ON_SALE', 'BATCH_PREP');

-- CreateEnum
CREATE TYPE "PrepBatchOrderState" AS ENUM ('DRAFT', 'CONFIRMED', 'IN_PROGRESS', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StockCountState" AS ENUM ('DRAFT', 'COUNTING', 'REVIEW', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PurchaseOrderState" AS ENUM ('DRAFT', 'SENT', 'CONFIRMED', 'PARTIAL', 'RECEIVED', 'BILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GoodsReceiptState" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "UnitOfMeasure" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "dimension" "UomDimension" NOT NULL,
    "referenceUomId" TEXT,
    "relativeFactor" DECIMAL(18,8) NOT NULL DEFAULT 1,
    "absoluteFactor" DECIMAL(18,8) NOT NULL DEFAULT 1,
    "parentPath" TEXT NOT NULL DEFAULT '/',
    "roundingScale" INTEGER NOT NULL DEFAULT 4,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnitOfMeasure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "menuItemId" TEXT,
    "name" TEXT NOT NULL,
    "sku" TEXT,
    "barcode" TEXT,
    "categoryName" TEXT NOT NULL,
    "isIngredient" BOOLEAN NOT NULL DEFAULT true,
    "isPrepBatch" BOOLEAN NOT NULL DEFAULT false,
    "isPurchasable" BOOLEAN NOT NULL DEFAULT true,
    "trackInventory" BOOLEAN NOT NULL DEFAULT true,
    "stockUomId" TEXT NOT NULL,
    "purchaseUomId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemUomAlias" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "uomId" TEXT NOT NULL,
    "barcode" TEXT,
    "customToStock" DECIMAL(18,8),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemUomAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BranchItemState" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "avgUnitCostCents" INTEGER NOT NULL DEFAULT 0,
    "avgCostSubCents" INTEGER NOT NULL DEFAULT 0,
    "lastCostCents" INTEGER NOT NULL DEFAULT 0,
    "onHandQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "reservedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "incomingQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchItemState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorageZone" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "usage" "StorageZoneUsage" NOT NULL,
    "isDefaultStock" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StorageZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockBalance" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "reservedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "lastCountedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WasteReasonTag" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WasteReasonTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMove" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "kind" "StockMoveKind" NOT NULL,
    "state" "StockMoveState" NOT NULL DEFAULT 'DRAFT',
    "itemId" TEXT NOT NULL,
    "srcZoneId" TEXT NOT NULL,
    "destZoneId" TEXT NOT NULL,
    "uomId" TEXT NOT NULL,
    "requestedQty" DECIMAL(14,4) NOT NULL,
    "doneQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "stockUomDoneQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "totalValueCents" INTEGER NOT NULL DEFAULT 0,
    "originType" TEXT,
    "originId" TEXT,
    "wasteReasonId" TEXT,
    "notes" TEXT,
    "doneAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recipe" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "menuItemId" TEXT,
    "outputInventoryItemId" TEXT,
    "name" TEXT NOT NULL,
    "mode" "RecipeMode" NOT NULL DEFAULT 'BACKFLUSH_ON_SALE',
    "outputQty" DECIMAL(14,4) NOT NULL DEFAULT 1,
    "outputUomId" TEXT NOT NULL,
    "batchYieldPct" DECIMAL(7,4) NOT NULL DEFAULT 100,
    "prepMinutes" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Recipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipeLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "recipeId" TEXT NOT NULL,
    "componentItemId" TEXT NOT NULL,
    "netQty" DECIMAL(14,4) NOT NULL,
    "yieldPct" DECIMAL(7,4) NOT NULL DEFAULT 100,
    "uomId" TEXT NOT NULL,
    "isOptional" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecipeLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrepBatchOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "recipeId" TEXT NOT NULL,
    "outputItemId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "state" "PrepBatchOrderState" NOT NULL DEFAULT 'DRAFT',
    "plannedQty" DECIMAL(14,4) NOT NULL,
    "producedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "uomId" TEXT NOT NULL,
    "srcZoneId" TEXT NOT NULL,
    "destZoneId" TEXT NOT NULL,
    "totalInputCents" INTEGER NOT NULL DEFAULT 0,
    "unitOutputCents" INTEGER NOT NULL DEFAULT 0,
    "finishedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrepBatchOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockCountSession" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "zoneId" TEXT,
    "name" TEXT NOT NULL,
    "state" "StockCountState" NOT NULL DEFAULT 'DRAFT',
    "blindMode" BOOLEAN NOT NULL DEFAULT true,
    "snapshotAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "postedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockCountSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockCountLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,
    "theoreticalQty" DECIMAL(14,4) NOT NULL,
    "countedQty" DECIMAL(14,4),
    "countUomId" TEXT NOT NULL,
    "diffStockQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "varianceCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockCountLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "taxId" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "paymentDays" INTEGER NOT NULL DEFAULT 0,
    "leadDays" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierPriceEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "supplierId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "vendorSku" TEXT,
    "purchaseUomId" TEXT NOT NULL,
    "minQty" DECIMAL(14,4) NOT NULL DEFAULT 1,
    "unitPriceCents" INTEGER NOT NULL,
    "leadDays" INTEGER NOT NULL DEFAULT 1,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierPriceEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReorderRule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,
    "preferredSupplierId" TEXT,
    "orderUomId" TEXT,
    "minQty" DECIMAL(14,4) NOT NULL,
    "maxQty" DECIMAL(14,4) NOT NULL,
    "safetyDays" INTEGER NOT NULL DEFAULT 1,
    "lookbackDays" INTEGER NOT NULL DEFAULT 14,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReorderRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "vendorRef" TEXT,
    "state" "PurchaseOrderState" NOT NULL DEFAULT 'DRAFT',
    "expectedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "purchaseUomId" TEXT NOT NULL,
    "orderedQty" DECIMAL(14,4) NOT NULL,
    "receivedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "unitPriceCents" INTEGER NOT NULL,
    "taxRateBps" INTEGER NOT NULL DEFAULT 0,
    "lineSubtotalCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceipt" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "destZoneId" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "deliveryNoteRef" TEXT,
    "state" "GoodsReceiptState" NOT NULL DEFAULT 'DRAFT',
    "receivedAt" TIMESTAMP(3),
    "receivedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoodsReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceiptLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "goodsReceiptId" TEXT NOT NULL,
    "purchaseOrderLineId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "uomId" TEXT NOT NULL,
    "expectedQty" DECIMAL(14,4) NOT NULL,
    "receivedQty" DECIMAL(14,4) NOT NULL,
    "unitCostCents" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoodsReceiptLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UnitOfMeasure_organizationId_idx" ON "UnitOfMeasure"("organizationId");

-- CreateIndex
CREATE INDEX "UnitOfMeasure_referenceUomId_idx" ON "UnitOfMeasure"("referenceUomId");

-- CreateIndex
CREATE UNIQUE INDEX "UnitOfMeasure_organizationId_symbol_key" ON "UnitOfMeasure"("organizationId", "symbol");

-- CreateIndex
CREATE INDEX "InventoryItem_organizationId_idx" ON "InventoryItem"("organizationId");

-- CreateIndex
CREATE INDEX "InventoryItem_organizationId_barcode_idx" ON "InventoryItem"("organizationId", "barcode");

-- CreateIndex
CREATE INDEX "InventoryItem_menuItemId_idx" ON "InventoryItem"("menuItemId");

-- CreateIndex
CREATE INDEX "InventoryItem_stockUomId_idx" ON "InventoryItem"("stockUomId");

-- CreateIndex
CREATE INDEX "InventoryItem_purchaseUomId_idx" ON "InventoryItem"("purchaseUomId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_organizationId_sku_key" ON "InventoryItem"("organizationId", "sku");

-- CreateIndex
CREATE INDEX "ItemUomAlias_organizationId_idx" ON "ItemUomAlias"("organizationId");

-- CreateIndex
CREATE INDEX "ItemUomAlias_organizationId_barcode_idx" ON "ItemUomAlias"("organizationId", "barcode");

-- CreateIndex
CREATE INDEX "ItemUomAlias_uomId_idx" ON "ItemUomAlias"("uomId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemUomAlias_itemId_uomId_key" ON "ItemUomAlias"("itemId", "uomId");

-- CreateIndex
CREATE INDEX "BranchItemState_organizationId_idx" ON "BranchItemState"("organizationId");

-- CreateIndex
CREATE INDEX "BranchItemState_organizationId_locationId_idx" ON "BranchItemState"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "BranchItemState_itemId_idx" ON "BranchItemState"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchItemState_organizationId_locationId_itemId_key" ON "BranchItemState"("organizationId", "locationId", "itemId");

-- CreateIndex
CREATE INDEX "StorageZone_organizationId_idx" ON "StorageZone"("organizationId");

-- CreateIndex
CREATE INDEX "StorageZone_organizationId_locationId_idx" ON "StorageZone"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "StorageZone_locationId_usage_idx" ON "StorageZone"("locationId", "usage");

-- CreateIndex
CREATE UNIQUE INDEX "StorageZone_organizationId_locationId_name_key" ON "StorageZone"("organizationId", "locationId", "name");

-- CreateIndex
CREATE INDEX "StockBalance_organizationId_idx" ON "StockBalance"("organizationId");

-- CreateIndex
CREATE INDEX "StockBalance_organizationId_locationId_idx" ON "StockBalance"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "StockBalance_itemId_idx" ON "StockBalance"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "StockBalance_organizationId_zoneId_itemId_key" ON "StockBalance"("organizationId", "zoneId", "itemId");

-- CreateIndex
CREATE INDEX "WasteReasonTag_organizationId_idx" ON "WasteReasonTag"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "WasteReasonTag_organizationId_name_key" ON "WasteReasonTag"("organizationId", "name");

-- CreateIndex
CREATE INDEX "StockMove_organizationId_idx" ON "StockMove"("organizationId");

-- CreateIndex
CREATE INDEX "StockMove_organizationId_locationId_createdAt_idx" ON "StockMove"("organizationId", "locationId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMove_itemId_state_idx" ON "StockMove"("itemId", "state");

-- CreateIndex
CREATE INDEX "StockMove_originType_originId_idx" ON "StockMove"("originType", "originId");

-- CreateIndex
CREATE INDEX "StockMove_srcZoneId_idx" ON "StockMove"("srcZoneId");

-- CreateIndex
CREATE INDEX "StockMove_destZoneId_idx" ON "StockMove"("destZoneId");

-- CreateIndex
CREATE INDEX "Recipe_organizationId_idx" ON "Recipe"("organizationId");

-- CreateIndex
CREATE INDEX "Recipe_organizationId_locationId_idx" ON "Recipe"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "Recipe_menuItemId_idx" ON "Recipe"("menuItemId");

-- CreateIndex
CREATE INDEX "Recipe_outputInventoryItemId_idx" ON "Recipe"("outputInventoryItemId");

-- CreateIndex
CREATE INDEX "RecipeLine_organizationId_idx" ON "RecipeLine"("organizationId");

-- CreateIndex
CREATE INDEX "RecipeLine_recipeId_idx" ON "RecipeLine"("recipeId");

-- CreateIndex
CREATE INDEX "RecipeLine_componentItemId_idx" ON "RecipeLine"("componentItemId");

-- CreateIndex
CREATE INDEX "PrepBatchOrder_organizationId_idx" ON "PrepBatchOrder"("organizationId");

-- CreateIndex
CREATE INDEX "PrepBatchOrder_organizationId_locationId_state_idx" ON "PrepBatchOrder"("organizationId", "locationId", "state");

-- CreateIndex
CREATE INDEX "PrepBatchOrder_recipeId_idx" ON "PrepBatchOrder"("recipeId");

-- CreateIndex
CREATE UNIQUE INDEX "PrepBatchOrder_organizationId_reference_key" ON "PrepBatchOrder"("organizationId", "reference");

-- CreateIndex
CREATE INDEX "StockCountSession_organizationId_idx" ON "StockCountSession"("organizationId");

-- CreateIndex
CREATE INDEX "StockCountSession_organizationId_locationId_state_idx" ON "StockCountSession"("organizationId", "locationId", "state");

-- CreateIndex
CREATE INDEX "StockCountLine_organizationId_idx" ON "StockCountLine"("organizationId");

-- CreateIndex
CREATE INDEX "StockCountLine_sessionId_idx" ON "StockCountLine"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "StockCountLine_sessionId_itemId_zoneId_key" ON "StockCountLine"("sessionId", "itemId", "zoneId");

-- CreateIndex
CREATE INDEX "Supplier_organizationId_idx" ON "Supplier"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_organizationId_name_key" ON "Supplier"("organizationId", "name");

-- CreateIndex
CREATE INDEX "SupplierPriceEntry_organizationId_idx" ON "SupplierPriceEntry"("organizationId");

-- CreateIndex
CREATE INDEX "SupplierPriceEntry_organizationId_locationId_idx" ON "SupplierPriceEntry"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "SupplierPriceEntry_supplierId_idx" ON "SupplierPriceEntry"("supplierId");

-- CreateIndex
CREATE INDEX "SupplierPriceEntry_itemId_priority_idx" ON "SupplierPriceEntry"("itemId", "priority");

-- CreateIndex
CREATE INDEX "ReorderRule_organizationId_idx" ON "ReorderRule"("organizationId");

-- CreateIndex
CREATE INDEX "ReorderRule_organizationId_locationId_idx" ON "ReorderRule"("organizationId", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "ReorderRule_organizationId_locationId_itemId_zoneId_key" ON "ReorderRule"("organizationId", "locationId", "itemId", "zoneId");

-- CreateIndex
CREATE INDEX "PurchaseOrder_organizationId_idx" ON "PurchaseOrder"("organizationId");

-- CreateIndex
CREATE INDEX "PurchaseOrder_organizationId_locationId_state_idx" ON "PurchaseOrder"("organizationId", "locationId", "state");

-- CreateIndex
CREATE INDEX "PurchaseOrder_supplierId_idx" ON "PurchaseOrder"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_organizationId_orderNumber_key" ON "PurchaseOrder"("organizationId", "orderNumber");

-- CreateIndex
CREATE INDEX "PurchaseOrderLine_organizationId_idx" ON "PurchaseOrderLine"("organizationId");

-- CreateIndex
CREATE INDEX "PurchaseOrderLine_purchaseOrderId_idx" ON "PurchaseOrderLine"("purchaseOrderId");

-- CreateIndex
CREATE INDEX "PurchaseOrderLine_itemId_idx" ON "PurchaseOrderLine"("itemId");

-- CreateIndex
CREATE INDEX "GoodsReceipt_organizationId_idx" ON "GoodsReceipt"("organizationId");

-- CreateIndex
CREATE INDEX "GoodsReceipt_organizationId_locationId_state_idx" ON "GoodsReceipt"("organizationId", "locationId", "state");

-- CreateIndex
CREATE INDEX "GoodsReceipt_purchaseOrderId_idx" ON "GoodsReceipt"("purchaseOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceipt_organizationId_receiptNumber_key" ON "GoodsReceipt"("organizationId", "receiptNumber");

-- CreateIndex
CREATE INDEX "GoodsReceiptLine_organizationId_idx" ON "GoodsReceiptLine"("organizationId");

-- CreateIndex
CREATE INDEX "GoodsReceiptLine_goodsReceiptId_idx" ON "GoodsReceiptLine"("goodsReceiptId");

-- CreateIndex
CREATE INDEX "GoodsReceiptLine_purchaseOrderLineId_idx" ON "GoodsReceiptLine"("purchaseOrderLineId");

-- AddForeignKey
ALTER TABLE "UnitOfMeasure" ADD CONSTRAINT "UnitOfMeasure_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitOfMeasure" ADD CONSTRAINT "UnitOfMeasure_referenceUomId_fkey" FOREIGN KEY ("referenceUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_stockUomId_fkey" FOREIGN KEY ("stockUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_purchaseUomId_fkey" FOREIGN KEY ("purchaseUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemUomAlias" ADD CONSTRAINT "ItemUomAlias_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemUomAlias" ADD CONSTRAINT "ItemUomAlias_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemUomAlias" ADD CONSTRAINT "ItemUomAlias_uomId_fkey" FOREIGN KEY ("uomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchItemState" ADD CONSTRAINT "BranchItemState_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchItemState" ADD CONSTRAINT "BranchItemState_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchItemState" ADD CONSTRAINT "BranchItemState_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorageZone" ADD CONSTRAINT "StorageZone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorageZone" ADD CONSTRAINT "StorageZone_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WasteReasonTag" ADD CONSTRAINT "WasteReasonTag_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_srcZoneId_fkey" FOREIGN KEY ("srcZoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_destZoneId_fkey" FOREIGN KEY ("destZoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_uomId_fkey" FOREIGN KEY ("uomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_wasteReasonId_fkey" FOREIGN KEY ("wasteReasonId") REFERENCES "WasteReasonTag"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_outputInventoryItemId_fkey" FOREIGN KEY ("outputInventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_outputUomId_fkey" FOREIGN KEY ("outputUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeLine" ADD CONSTRAINT "RecipeLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeLine" ADD CONSTRAINT "RecipeLine_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeLine" ADD CONSTRAINT "RecipeLine_componentItemId_fkey" FOREIGN KEY ("componentItemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeLine" ADD CONSTRAINT "RecipeLine_uomId_fkey" FOREIGN KEY ("uomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_outputItemId_fkey" FOREIGN KEY ("outputItemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_uomId_fkey" FOREIGN KEY ("uomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_srcZoneId_fkey" FOREIGN KEY ("srcZoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_destZoneId_fkey" FOREIGN KEY ("destZoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepBatchOrder" ADD CONSTRAINT "PrepBatchOrder_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "StorageZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "StockCountSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_countUomId_fkey" FOREIGN KEY ("countUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPriceEntry" ADD CONSTRAINT "SupplierPriceEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPriceEntry" ADD CONSTRAINT "SupplierPriceEntry_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPriceEntry" ADD CONSTRAINT "SupplierPriceEntry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPriceEntry" ADD CONSTRAINT "SupplierPriceEntry_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPriceEntry" ADD CONSTRAINT "SupplierPriceEntry_purchaseUomId_fkey" FOREIGN KEY ("purchaseUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_preferredSupplierId_fkey" FOREIGN KEY ("preferredSupplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_orderUomId_fkey" FOREIGN KEY ("orderUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_purchaseUomId_fkey" FOREIGN KEY ("purchaseUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_destZoneId_fkey" FOREIGN KEY ("destZoneId") REFERENCES "StorageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_receivedByUserId_fkey" FOREIGN KEY ("receivedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptLine" ADD CONSTRAINT "GoodsReceiptLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptLine" ADD CONSTRAINT "GoodsReceiptLine_goodsReceiptId_fkey" FOREIGN KEY ("goodsReceiptId") REFERENCES "GoodsReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptLine" ADD CONSTRAINT "GoodsReceiptLine_purchaseOrderLineId_fkey" FOREIGN KEY ("purchaseOrderLineId") REFERENCES "PurchaseOrderLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptLine" ADD CONSTRAINT "GoodsReceiptLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptLine" ADD CONSTRAINT "GoodsReceiptLine_uomId_fkey" FOREIGN KEY ("uomId") REFERENCES "UnitOfMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ensure dolphin_app has CRUD grants on all newly created tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dolphin_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dolphin_app;

-- Row-Level Security: UnitOfMeasure
ALTER TABLE "UnitOfMeasure" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UnitOfMeasure" FORCE ROW LEVEL SECURITY;
CREATE POLICY "unit_of_measure_tenant_isolation" ON "UnitOfMeasure"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: InventoryItem
ALTER TABLE "InventoryItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InventoryItem" FORCE ROW LEVEL SECURITY;
CREATE POLICY "inventory_item_tenant_isolation" ON "InventoryItem"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ItemUomAlias
ALTER TABLE "ItemUomAlias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ItemUomAlias" FORCE ROW LEVEL SECURITY;
CREATE POLICY "item_uom_alias_tenant_isolation" ON "ItemUomAlias"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: BranchItemState
ALTER TABLE "BranchItemState" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BranchItemState" FORCE ROW LEVEL SECURITY;
CREATE POLICY "branch_item_state_tenant_isolation" ON "BranchItemState"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: StorageZone
ALTER TABLE "StorageZone" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StorageZone" FORCE ROW LEVEL SECURITY;
CREATE POLICY "storage_zone_tenant_isolation" ON "StorageZone"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: StockBalance
ALTER TABLE "StockBalance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockBalance" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stock_balance_tenant_isolation" ON "StockBalance"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: WasteReasonTag
ALTER TABLE "WasteReasonTag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WasteReasonTag" FORCE ROW LEVEL SECURITY;
CREATE POLICY "waste_reason_tag_tenant_isolation" ON "WasteReasonTag"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: StockMove
ALTER TABLE "StockMove" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockMove" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stock_move_tenant_isolation" ON "StockMove"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: Recipe
ALTER TABLE "Recipe" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Recipe" FORCE ROW LEVEL SECURITY;
CREATE POLICY "recipe_tenant_isolation" ON "Recipe"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: RecipeLine
ALTER TABLE "RecipeLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RecipeLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "recipe_line_tenant_isolation" ON "RecipeLine"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PrepBatchOrder
ALTER TABLE "PrepBatchOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrepBatchOrder" FORCE ROW LEVEL SECURITY;
CREATE POLICY "prep_batch_order_tenant_isolation" ON "PrepBatchOrder"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: StockCountSession
ALTER TABLE "StockCountSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockCountSession" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stock_count_session_tenant_isolation" ON "StockCountSession"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: StockCountLine
ALTER TABLE "StockCountLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockCountLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stock_count_line_tenant_isolation" ON "StockCountLine"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: Supplier
ALTER TABLE "Supplier" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Supplier" FORCE ROW LEVEL SECURITY;
CREATE POLICY "supplier_tenant_isolation" ON "Supplier"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: SupplierPriceEntry
ALTER TABLE "SupplierPriceEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SupplierPriceEntry" FORCE ROW LEVEL SECURITY;
CREATE POLICY "supplier_price_entry_tenant_isolation" ON "SupplierPriceEntry"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ReorderRule
ALTER TABLE "ReorderRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReorderRule" FORCE ROW LEVEL SECURITY;
CREATE POLICY "reorder_rule_tenant_isolation" ON "ReorderRule"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PurchaseOrder
ALTER TABLE "PurchaseOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PurchaseOrder" FORCE ROW LEVEL SECURITY;
CREATE POLICY "purchase_order_tenant_isolation" ON "PurchaseOrder"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PurchaseOrderLine
ALTER TABLE "PurchaseOrderLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PurchaseOrderLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "purchase_order_line_tenant_isolation" ON "PurchaseOrderLine"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: GoodsReceipt
ALTER TABLE "GoodsReceipt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GoodsReceipt" FORCE ROW LEVEL SECURITY;
CREATE POLICY "goods_receipt_tenant_isolation" ON "GoodsReceipt"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: GoodsReceiptLine
ALTER TABLE "GoodsReceiptLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GoodsReceiptLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "goods_receipt_line_tenant_isolation" ON "GoodsReceiptLine"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));
