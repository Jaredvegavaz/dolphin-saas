-- CreateEnum
CREATE TYPE "TaxCategory" AS ENUM ('IVA', 'IEPS', 'ISH', 'OTHER');

-- CreateEnum
CREATE TYPE "PricelistScope" AS ENUM ('ALL', 'CATEGORY', 'ITEM', 'VARIANT');

-- CreateEnum
CREATE TYPE "PricelistComputeType" AS ENUM ('FIXED', 'PERCENT_DISCOUNT');

-- CreateEnum
CREATE TYPE "MenuItemType" AS ENUM ('CONSUMABLE', 'SERVICE', 'COMBO');

-- CreateEnum
CREATE TYPE "ModifierSelectionType" AS ENUM ('SINGLE', 'MULTI');

-- CreateEnum
CREATE TYPE "PosTerminalMode" AS ENUM ('RESTAURANT', 'BAR', 'COUNTER', 'KIOSK');

-- CreateEnum
CREATE TYPE "PaymentMethodBucket" AS ENUM ('CASH', 'CARD', 'TRANSFER', 'WALLET_MP', 'DELIVERY_PLATFORM_PREPAID', 'DELIVERY_PLATFORM_CASH');

-- CreateEnum
CREATE TYPE "PosSessionState" AS ENUM ('OPENING_CONTROL', 'OPENED', 'CLOSING_CONTROL', 'CLOSED');

-- CreateEnum
CREATE TYPE "CashMovementType" AS ENUM ('CASH_IN', 'CASH_OUT', 'OPENING_DIFF', 'CLOSING_DIFF');

-- CreateEnum
CREATE TYPE "PosOrderState" AS ENUM ('DRAFT', 'PAID', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PosServiceType" AS ENUM ('DINE_IN', 'TAKEOUT', 'DELIVERY');

-- CreateEnum
CREATE TYPE "PosOrderSource" AS ENUM ('POS', 'WAITER', 'MOBILE_QR', 'STOREFRONT', 'DELIVERY_APP');

-- CreateEnum
CREATE TYPE "KdsStatus" AS ENUM ('PENDING', 'IN_PREP', 'READY', 'DELIVERED');

-- CreateEnum
CREATE TYPE "KdsItemStatus" AS ENUM ('PENDING', 'IN_PREP', 'READY', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OrderPaymentStatus" AS ENUM ('PENDING', 'DONE', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PrinterUseType" AS ENUM ('PREPARATION', 'RECEIPT');

-- CreateEnum
CREATE TYPE "PrinterDriverType" AS ENUM ('BROWSER', 'WEB_USB', 'RAWBT');

-- CreateEnum
CREATE TYPE "PrinterPaperSize" AS ENUM ('MM_80', 'MM_58');

-- CreateEnum
CREATE TYPE "PrintJobType" AS ENUM ('KITCHEN_DELTA', 'PRE_BILL', 'CUSTOMER_RECEIPT', 'SHIFT_CLOSE');

-- CreateEnum
CREATE TYPE "PrintJobStatus" AS ENUM ('PENDING', 'CLAIMED', 'PRINTED', 'FAILED');

-- CreateTable
CREATE TABLE "Tax" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "receiptLabel" TEXT NOT NULL,
    "taxCategory" "TaxCategory" NOT NULL,
    "rateBps" INTEGER NOT NULL,
    "priceInclude" BOOLEAN NOT NULL DEFAULT true,
    "includeBaseAmount" BOOLEAN NOT NULL DEFAULT false,
    "isBaseAffected" BOOLEAN NOT NULL DEFAULT true,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "satTaxCode" TEXT NOT NULL DEFAULT '002',
    "satFactorType" TEXT NOT NULL DEFAULT 'TASA',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tax_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiscalPosition" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FiscalPosition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiscalPositionTaxMap" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fiscalPositionId" TEXT NOT NULL,
    "sourceTaxId" TEXT NOT NULL,
    "destTaxId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FiscalPositionTaxMap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pricelist" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pricelist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricelistRule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "pricelistId" TEXT NOT NULL,
    "scope" "PricelistScope" NOT NULL,
    "targetId" TEXT,
    "minQty" DECIMAL(14,4) NOT NULL DEFAULT 1,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "computeType" "PricelistComputeType" NOT NULL,
    "fixedPriceCents" INTEGER,
    "discountBps" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricelistRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuCategory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "parentId" TEXT,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "colorToken" TEXT,
    "imageUrl" TEXT,
    "availableFromHour" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "availableUntilHour" DOUBLE PRECISION NOT NULL DEFAULT 24,
    "defaultCourseTemplateId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "categoryId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sku" TEXT,
    "barcode" TEXT,
    "imageUrl" TEXT,
    "itemType" "MenuItemType" NOT NULL DEFAULT 'CONSUMABLE',
    "basePriceCents" INTEGER NOT NULL,
    "costCents" INTEGER NOT NULL DEFAULT 0,
    "prepTimeMinutes" INTEGER NOT NULL DEFAULT 8,
    "hasMedicalAllergyWarning" BOOLEAN NOT NULL DEFAULT false,
    "allergenTags" TEXT[],
    "availableInPos" BOOLEAN NOT NULL DEFAULT true,
    "availableInSelfOrder" BOOLEAN NOT NULL DEFAULT true,
    "isFavorite" BOOLEAN NOT NULL DEFAULT false,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "satClaveProdServ" TEXT NOT NULL DEFAULT '90101501',
    "satClaveUnidad" TEXT NOT NULL DEFAULT 'E48',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItemTax" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "taxId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuItemTax_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItemVariant" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sku" TEXT,
    "barcode" TEXT,
    "priceCents" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuItemVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModifierGroup" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "selectionType" "ModifierSelectionType" NOT NULL DEFAULT 'SINGLE',
    "minSelect" INTEGER NOT NULL DEFAULT 0,
    "maxSelect" INTEGER NOT NULL DEFAULT 1,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModifierGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModifierOption" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "modifierGroupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceExtraCents" INTEGER NOT NULL DEFAULT 0,
    "excludedOptionIds" TEXT[],
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModifierOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItemModifierGroup" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "modifierGroupId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuItemModifierGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComboGroup" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "basePriceCents" INTEGER NOT NULL,
    "qtyFree" INTEGER NOT NULL DEFAULT 1,
    "qtyMax" INTEGER NOT NULL DEFAULT 1,
    "isUpsell" BOOLEAN NOT NULL DEFAULT false,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComboGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComboItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "comboGroupId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "extraPriceCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComboItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemSnooze" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "reason" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemSnooze_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RestaurantFloor" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "layoutConfig" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RestaurantFloor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RestaurantTable" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "floorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tableNumber" INTEGER NOT NULL,
    "seats" INTEGER NOT NULL DEFAULT 4,
    "parentTableId" TEXT,
    "parentSide" TEXT,
    "qrIdentifier" TEXT NOT NULL,
    "posX" INTEGER NOT NULL DEFAULT 0,
    "posY" INTEGER NOT NULL DEFAULT 0,
    "width" INTEGER NOT NULL DEFAULT 110,
    "height" INTEGER NOT NULL DEFAULT 110,
    "shape" TEXT NOT NULL DEFAULT 'rect',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RestaurantTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosTerminalConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" "PosTerminalMode" NOT NULL DEFAULT 'RESTAURANT',
    "cashControlEnabled" BOOLEAN NOT NULL DEFAULT true,
    "maxClosingDiffCents" INTEGER NOT NULL DEFAULT 10000,
    "roundingIncrementCents" INTEGER NOT NULL DEFAULT 0,
    "onlyRoundCashMethod" BOOLEAN NOT NULL DEFAULT true,
    "tipPresetBps" INTEGER[],
    "defaultFiscalPositionId" TEXT,
    "defaultPricelistId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PosTerminalConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMethodConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bucket" "PaymentMethodBucket" NOT NULL,
    "satFormaPagoCode" TEXT NOT NULL DEFAULT '01',
    "opensCashDrawer" BOOLEAN NOT NULL DEFAULT false,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentMethodConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosSession" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "terminalConfigId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "openedByUserId" TEXT NOT NULL,
    "closedByUserId" TEXT,
    "currentOperatorEmployeeId" TEXT,
    "state" "PosSessionState" NOT NULL DEFAULT 'OPENING_CONTROL',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "openingCashCents" INTEGER NOT NULL DEFAULT 0,
    "expectedCashCents" INTEGER NOT NULL DEFAULT 0,
    "closingCashCents" INTEGER,
    "closingDiffCents" INTEGER,
    "openingNotes" TEXT,
    "closingNotes" TEXT,
    "closingSummaryJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PosSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashMovement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "employeeId" TEXT,
    "createdByUserId" TEXT,
    "type" "CashMovementType" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "sessionId" TEXT,
    "terminalConfigId" TEXT,
    "orderNumber" TEXT NOT NULL,
    "dailyFolio" INTEGER NOT NULL,
    "ticketCode" TEXT NOT NULL,
    "state" "PosOrderState" NOT NULL DEFAULT 'DRAFT',
    "serviceType" "PosServiceType" NOT NULL DEFAULT 'DINE_IN',
    "source" "PosOrderSource" NOT NULL DEFAULT 'POS',
    "tableId" TEXT,
    "guestCount" INTEGER NOT NULL DEFAULT 1,
    "billRequested" BOOLEAN NOT NULL DEFAULT false,
    "operatorEmployeeId" TEXT,
    "createdByUserId" TEXT,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "pricelistId" TEXT,
    "fiscalPositionId" TEXT,
    "isRefund" BOOLEAN NOT NULL DEFAULT false,
    "refundedOrderId" TEXT,
    "splitParentOrderId" TEXT,
    "subtotalExclCents" INTEGER NOT NULL DEFAULT 0,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "tipCents" INTEGER NOT NULL DEFAULT 0,
    "roundingDiffCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "paidCents" INTEGER NOT NULL DEFAULT 0,
    "changeCents" INTEGER NOT NULL DEFAULT 0,
    "customerNote" TEXT,
    "kitchenNote" TEXT,
    "hasAllergy" BOOLEAN NOT NULL DEFAULT false,
    "allergyAckAt" TIMESTAMP(3),
    "allergyAckByEmployeeId" TEXT,
    "kdsStatus" "KdsStatus" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PosOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderCourse" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "fired" BOOLEAN NOT NULL DEFAULT false,
    "firedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderCourse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosOrderLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "variantId" TEXT,
    "orderCourseId" TEXT,
    "comboParentLineId" TEXT,
    "refundedOrderLineId" TEXT,
    "productNameSnapshot" TEXT NOT NULL,
    "qty" DECIMAL(14,4) NOT NULL,
    "completedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "unitPriceCents" INTEGER NOT NULL,
    "modifierExtraCents" INTEGER NOT NULL DEFAULT 0,
    "discountBps" INTEGER NOT NULL DEFAULT 0,
    "subtotalExclCents" INTEGER NOT NULL,
    "taxCents" INTEGER NOT NULL,
    "subtotalInclCents" INTEGER NOT NULL,
    "taxSnapshotJson" JSONB NOT NULL,
    "modifiersSnapshotJson" JSONB,
    "customerNote" TEXT,
    "kitchenNote" TEXT,
    "kdsItemStatus" "KdsItemStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PosOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrepOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "stationName" TEXT,
    "sentByEmployeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrepOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrepLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "prepOrderId" TEXT NOT NULL,
    "orderLineId" TEXT,
    "uuid" TEXT NOT NULL,
    "productNameSnapshot" TEXT NOT NULL,
    "deltaQty" DECIMAL(14,4) NOT NULL,
    "modifiersText" TEXT,
    "note" TEXT,
    "isCancellation" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrepLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderPayment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sessionId" TEXT,
    "paymentMethodId" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "tipCents" INTEGER NOT NULL DEFAULT 0,
    "isChange" BOOLEAN NOT NULL DEFAULT false,
    "status" "OrderPaymentStatus" NOT NULL DEFAULT 'DONE',
    "reference" TEXT,
    "createdByEmployeeId" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KitchenPrinter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "useType" "PrinterUseType" NOT NULL,
    "driverType" "PrinterDriverType" NOT NULL,
    "paperSize" "PrinterPaperSize" NOT NULL DEFAULT 'MM_80',
    "openCashDrawer" BOOLEAN NOT NULL DEFAULT false,
    "routedCategoryIds" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KitchenPrinter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrintJob" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "printerId" TEXT,
    "orderId" TEXT,
    "jobType" "PrintJobType" NOT NULL,
    "status" "PrintJobStatus" NOT NULL DEFAULT 'PENDING',
    "payloadText" TEXT NOT NULL,
    "escposBase64" TEXT,
    "claimedByDevice" TEXT,
    "claimedAt" TIMESTAMP(3),
    "printedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrintJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Tax_organizationId_idx" ON "Tax"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Tax_organizationId_code_key" ON "Tax"("organizationId", "code");

-- CreateIndex
CREATE INDEX "FiscalPosition_organizationId_idx" ON "FiscalPosition"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "FiscalPosition_organizationId_name_key" ON "FiscalPosition"("organizationId", "name");

-- CreateIndex
CREATE INDEX "FiscalPositionTaxMap_organizationId_idx" ON "FiscalPositionTaxMap"("organizationId");

-- CreateIndex
CREATE INDEX "FiscalPositionTaxMap_fiscalPositionId_idx" ON "FiscalPositionTaxMap"("fiscalPositionId");

-- CreateIndex
CREATE INDEX "FiscalPositionTaxMap_sourceTaxId_idx" ON "FiscalPositionTaxMap"("sourceTaxId");

-- CreateIndex
CREATE INDEX "FiscalPositionTaxMap_destTaxId_idx" ON "FiscalPositionTaxMap"("destTaxId");

-- CreateIndex
CREATE UNIQUE INDEX "FiscalPositionTaxMap_fiscalPositionId_sourceTaxId_key" ON "FiscalPositionTaxMap"("fiscalPositionId", "sourceTaxId");

-- CreateIndex
CREATE INDEX "Pricelist_organizationId_idx" ON "Pricelist"("organizationId");

-- CreateIndex
CREATE INDEX "Pricelist_organizationId_locationId_idx" ON "Pricelist"("organizationId", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "Pricelist_organizationId_name_key" ON "Pricelist"("organizationId", "name");

-- CreateIndex
CREATE INDEX "PricelistRule_organizationId_idx" ON "PricelistRule"("organizationId");

-- CreateIndex
CREATE INDEX "PricelistRule_pricelistId_idx" ON "PricelistRule"("pricelistId");

-- CreateIndex
CREATE INDEX "PricelistRule_organizationId_scope_targetId_idx" ON "PricelistRule"("organizationId", "scope", "targetId");

-- CreateIndex
CREATE INDEX "MenuCategory_organizationId_idx" ON "MenuCategory"("organizationId");

-- CreateIndex
CREATE INDEX "MenuCategory_organizationId_locationId_idx" ON "MenuCategory"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "MenuCategory_parentId_idx" ON "MenuCategory"("parentId");

-- CreateIndex
CREATE INDEX "MenuCategory_defaultCourseTemplateId_idx" ON "MenuCategory"("defaultCourseTemplateId");

-- CreateIndex
CREATE INDEX "MenuItem_organizationId_idx" ON "MenuItem"("organizationId");

-- CreateIndex
CREATE INDEX "MenuItem_organizationId_locationId_idx" ON "MenuItem"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "MenuItem_categoryId_idx" ON "MenuItem"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuItem_organizationId_sku_key" ON "MenuItem"("organizationId", "sku");

-- CreateIndex
CREATE INDEX "MenuItemTax_organizationId_idx" ON "MenuItemTax"("organizationId");

-- CreateIndex
CREATE INDEX "MenuItemTax_taxId_idx" ON "MenuItemTax"("taxId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuItemTax_menuItemId_taxId_key" ON "MenuItemTax"("menuItemId", "taxId");

-- CreateIndex
CREATE INDEX "MenuItemVariant_organizationId_idx" ON "MenuItemVariant"("organizationId");

-- CreateIndex
CREATE INDEX "MenuItemVariant_menuItemId_idx" ON "MenuItemVariant"("menuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuItemVariant_organizationId_sku_key" ON "MenuItemVariant"("organizationId", "sku");

-- CreateIndex
CREATE INDEX "ModifierGroup_organizationId_idx" ON "ModifierGroup"("organizationId");

-- CreateIndex
CREATE INDEX "ModifierOption_organizationId_idx" ON "ModifierOption"("organizationId");

-- CreateIndex
CREATE INDEX "ModifierOption_modifierGroupId_idx" ON "ModifierOption"("modifierGroupId");

-- CreateIndex
CREATE INDEX "MenuItemModifierGroup_organizationId_idx" ON "MenuItemModifierGroup"("organizationId");

-- CreateIndex
CREATE INDEX "MenuItemModifierGroup_modifierGroupId_idx" ON "MenuItemModifierGroup"("modifierGroupId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuItemModifierGroup_menuItemId_modifierGroupId_key" ON "MenuItemModifierGroup"("menuItemId", "modifierGroupId");

-- CreateIndex
CREATE INDEX "ComboGroup_organizationId_idx" ON "ComboGroup"("organizationId");

-- CreateIndex
CREATE INDEX "ComboGroup_menuItemId_idx" ON "ComboGroup"("menuItemId");

-- CreateIndex
CREATE INDEX "ComboItem_organizationId_idx" ON "ComboItem"("organizationId");

-- CreateIndex
CREATE INDEX "ComboItem_itemId_idx" ON "ComboItem"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "ComboItem_comboGroupId_itemId_key" ON "ComboItem"("comboGroupId", "itemId");

-- CreateIndex
CREATE INDEX "ItemSnooze_organizationId_idx" ON "ItemSnooze"("organizationId");

-- CreateIndex
CREATE INDEX "ItemSnooze_organizationId_locationId_idx" ON "ItemSnooze"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "ItemSnooze_locationId_menuItemId_idx" ON "ItemSnooze"("locationId", "menuItemId");

-- CreateIndex
CREATE INDEX "RestaurantFloor_organizationId_idx" ON "RestaurantFloor"("organizationId");

-- CreateIndex
CREATE INDEX "RestaurantFloor_organizationId_locationId_idx" ON "RestaurantFloor"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "RestaurantFloor_locationId_idx" ON "RestaurantFloor"("locationId");

-- CreateIndex
CREATE UNIQUE INDEX "RestaurantTable_qrIdentifier_key" ON "RestaurantTable"("qrIdentifier");

-- CreateIndex
CREATE INDEX "RestaurantTable_organizationId_idx" ON "RestaurantTable"("organizationId");

-- CreateIndex
CREATE INDEX "RestaurantTable_organizationId_locationId_idx" ON "RestaurantTable"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "RestaurantTable_floorId_idx" ON "RestaurantTable"("floorId");

-- CreateIndex
CREATE INDEX "RestaurantTable_parentTableId_idx" ON "RestaurantTable"("parentTableId");

-- CreateIndex
CREATE UNIQUE INDEX "RestaurantTable_floorId_tableNumber_key" ON "RestaurantTable"("floorId", "tableNumber");

-- CreateIndex
CREATE INDEX "CourseTemplate_organizationId_idx" ON "CourseTemplate"("organizationId");

-- CreateIndex
CREATE INDEX "CourseTemplate_organizationId_locationId_idx" ON "CourseTemplate"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PosTerminalConfig_organizationId_idx" ON "PosTerminalConfig"("organizationId");

-- CreateIndex
CREATE INDEX "PosTerminalConfig_organizationId_locationId_idx" ON "PosTerminalConfig"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PosTerminalConfig_locationId_idx" ON "PosTerminalConfig"("locationId");

-- CreateIndex
CREATE INDEX "PaymentMethodConfig_organizationId_idx" ON "PaymentMethodConfig"("organizationId");

-- CreateIndex
CREATE INDEX "PaymentMethodConfig_organizationId_locationId_idx" ON "PaymentMethodConfig"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PaymentMethodConfig_locationId_idx" ON "PaymentMethodConfig"("locationId");

-- CreateIndex
CREATE INDEX "PosSession_organizationId_idx" ON "PosSession"("organizationId");

-- CreateIndex
CREATE INDEX "PosSession_organizationId_locationId_idx" ON "PosSession"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PosSession_terminalConfigId_state_idx" ON "PosSession"("terminalConfigId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "PosSession_organizationId_code_key" ON "PosSession"("organizationId", "code");

-- CreateIndex
CREATE INDEX "CashMovement_organizationId_idx" ON "CashMovement"("organizationId");

-- CreateIndex
CREATE INDEX "CashMovement_organizationId_locationId_idx" ON "CashMovement"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "CashMovement_sessionId_idx" ON "CashMovement"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "PosOrder_uuid_key" ON "PosOrder"("uuid");

-- CreateIndex
CREATE INDEX "PosOrder_organizationId_idx" ON "PosOrder"("organizationId");

-- CreateIndex
CREATE INDEX "PosOrder_organizationId_locationId_idx" ON "PosOrder"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PosOrder_sessionId_idx" ON "PosOrder"("sessionId");

-- CreateIndex
CREATE INDEX "PosOrder_tableId_state_idx" ON "PosOrder"("tableId", "state");

-- CreateIndex
CREATE INDEX "PosOrder_locationId_kdsStatus_idx" ON "PosOrder"("locationId", "kdsStatus");

-- CreateIndex
CREATE UNIQUE INDEX "PosOrder_organizationId_orderNumber_key" ON "PosOrder"("organizationId", "orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "OrderCourse_uuid_key" ON "OrderCourse"("uuid");

-- CreateIndex
CREATE INDEX "OrderCourse_organizationId_idx" ON "OrderCourse"("organizationId");

-- CreateIndex
CREATE INDEX "OrderCourse_orderId_idx" ON "OrderCourse"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "PosOrderLine_uuid_key" ON "PosOrderLine"("uuid");

-- CreateIndex
CREATE INDEX "PosOrderLine_organizationId_idx" ON "PosOrderLine"("organizationId");

-- CreateIndex
CREATE INDEX "PosOrderLine_orderId_idx" ON "PosOrderLine"("orderId");

-- CreateIndex
CREATE INDEX "PosOrderLine_menuItemId_idx" ON "PosOrderLine"("menuItemId");

-- CreateIndex
CREATE INDEX "PosOrderLine_orderCourseId_idx" ON "PosOrderLine"("orderCourseId");

-- CreateIndex
CREATE INDEX "PosOrderLine_comboParentLineId_idx" ON "PosOrderLine"("comboParentLineId");

-- CreateIndex
CREATE UNIQUE INDEX "PrepOrder_uuid_key" ON "PrepOrder"("uuid");

-- CreateIndex
CREATE INDEX "PrepOrder_organizationId_idx" ON "PrepOrder"("organizationId");

-- CreateIndex
CREATE INDEX "PrepOrder_organizationId_locationId_idx" ON "PrepOrder"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PrepOrder_orderId_idx" ON "PrepOrder"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "PrepLine_uuid_key" ON "PrepLine"("uuid");

-- CreateIndex
CREATE INDEX "PrepLine_organizationId_idx" ON "PrepLine"("organizationId");

-- CreateIndex
CREATE INDEX "PrepLine_prepOrderId_idx" ON "PrepLine"("prepOrderId");

-- CreateIndex
CREATE INDEX "PrepLine_orderLineId_idx" ON "PrepLine"("orderLineId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderPayment_uuid_key" ON "OrderPayment"("uuid");

-- CreateIndex
CREATE INDEX "OrderPayment_organizationId_idx" ON "OrderPayment"("organizationId");

-- CreateIndex
CREATE INDEX "OrderPayment_organizationId_locationId_idx" ON "OrderPayment"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "OrderPayment_orderId_idx" ON "OrderPayment"("orderId");

-- CreateIndex
CREATE INDEX "OrderPayment_sessionId_idx" ON "OrderPayment"("sessionId");

-- CreateIndex
CREATE INDEX "KitchenPrinter_organizationId_idx" ON "KitchenPrinter"("organizationId");

-- CreateIndex
CREATE INDEX "KitchenPrinter_organizationId_locationId_idx" ON "KitchenPrinter"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "KitchenPrinter_locationId_idx" ON "KitchenPrinter"("locationId");

-- CreateIndex
CREATE INDEX "PrintJob_organizationId_idx" ON "PrintJob"("organizationId");

-- CreateIndex
CREATE INDEX "PrintJob_organizationId_locationId_idx" ON "PrintJob"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PrintJob_locationId_status_idx" ON "PrintJob"("locationId", "status");

-- CreateIndex
CREATE INDEX "PrintJob_orderId_idx" ON "PrintJob"("orderId");

-- AddForeignKey
ALTER TABLE "Tax" ADD CONSTRAINT "Tax_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalPosition" ADD CONSTRAINT "FiscalPosition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalPositionTaxMap" ADD CONSTRAINT "FiscalPositionTaxMap_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalPositionTaxMap" ADD CONSTRAINT "FiscalPositionTaxMap_fiscalPositionId_fkey" FOREIGN KEY ("fiscalPositionId") REFERENCES "FiscalPosition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalPositionTaxMap" ADD CONSTRAINT "FiscalPositionTaxMap_sourceTaxId_fkey" FOREIGN KEY ("sourceTaxId") REFERENCES "Tax"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalPositionTaxMap" ADD CONSTRAINT "FiscalPositionTaxMap_destTaxId_fkey" FOREIGN KEY ("destTaxId") REFERENCES "Tax"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pricelist" ADD CONSTRAINT "Pricelist_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pricelist" ADD CONSTRAINT "Pricelist_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricelistRule" ADD CONSTRAINT "PricelistRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricelistRule" ADD CONSTRAINT "PricelistRule_pricelistId_fkey" FOREIGN KEY ("pricelistId") REFERENCES "Pricelist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuCategory" ADD CONSTRAINT "MenuCategory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuCategory" ADD CONSTRAINT "MenuCategory_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuCategory" ADD CONSTRAINT "MenuCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "MenuCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuCategory" ADD CONSTRAINT "MenuCategory_defaultCourseTemplateId_fkey" FOREIGN KEY ("defaultCourseTemplateId") REFERENCES "CourseTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "MenuCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemTax" ADD CONSTRAINT "MenuItemTax_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemTax" ADD CONSTRAINT "MenuItemTax_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemTax" ADD CONSTRAINT "MenuItemTax_taxId_fkey" FOREIGN KEY ("taxId") REFERENCES "Tax"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemVariant" ADD CONSTRAINT "MenuItemVariant_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemVariant" ADD CONSTRAINT "MenuItemVariant_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModifierGroup" ADD CONSTRAINT "ModifierGroup_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModifierOption" ADD CONSTRAINT "ModifierOption_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModifierOption" ADD CONSTRAINT "ModifierOption_modifierGroupId_fkey" FOREIGN KEY ("modifierGroupId") REFERENCES "ModifierGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemModifierGroup" ADD CONSTRAINT "MenuItemModifierGroup_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemModifierGroup" ADD CONSTRAINT "MenuItemModifierGroup_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemModifierGroup" ADD CONSTRAINT "MenuItemModifierGroup_modifierGroupId_fkey" FOREIGN KEY ("modifierGroupId") REFERENCES "ModifierGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboGroup" ADD CONSTRAINT "ComboGroup_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboGroup" ADD CONSTRAINT "ComboGroup_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboItem" ADD CONSTRAINT "ComboItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboItem" ADD CONSTRAINT "ComboItem_comboGroupId_fkey" FOREIGN KEY ("comboGroupId") REFERENCES "ComboGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboItem" ADD CONSTRAINT "ComboItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemSnooze" ADD CONSTRAINT "ItemSnooze_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemSnooze" ADD CONSTRAINT "ItemSnooze_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemSnooze" ADD CONSTRAINT "ItemSnooze_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemSnooze" ADD CONSTRAINT "ItemSnooze_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestaurantFloor" ADD CONSTRAINT "RestaurantFloor_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestaurantFloor" ADD CONSTRAINT "RestaurantFloor_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestaurantTable" ADD CONSTRAINT "RestaurantTable_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestaurantTable" ADD CONSTRAINT "RestaurantTable_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestaurantTable" ADD CONSTRAINT "RestaurantTable_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "RestaurantFloor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestaurantTable" ADD CONSTRAINT "RestaurantTable_parentTableId_fkey" FOREIGN KEY ("parentTableId") REFERENCES "RestaurantTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseTemplate" ADD CONSTRAINT "CourseTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseTemplate" ADD CONSTRAINT "CourseTemplate_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosTerminalConfig" ADD CONSTRAINT "PosTerminalConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosTerminalConfig" ADD CONSTRAINT "PosTerminalConfig_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosTerminalConfig" ADD CONSTRAINT "PosTerminalConfig_defaultFiscalPositionId_fkey" FOREIGN KEY ("defaultFiscalPositionId") REFERENCES "FiscalPosition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosTerminalConfig" ADD CONSTRAINT "PosTerminalConfig_defaultPricelistId_fkey" FOREIGN KEY ("defaultPricelistId") REFERENCES "Pricelist"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethodConfig" ADD CONSTRAINT "PaymentMethodConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethodConfig" ADD CONSTRAINT "PaymentMethodConfig_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSession" ADD CONSTRAINT "PosSession_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSession" ADD CONSTRAINT "PosSession_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSession" ADD CONSTRAINT "PosSession_terminalConfigId_fkey" FOREIGN KEY ("terminalConfigId") REFERENCES "PosTerminalConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSession" ADD CONSTRAINT "PosSession_openedByUserId_fkey" FOREIGN KEY ("openedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSession" ADD CONSTRAINT "PosSession_closedByUserId_fkey" FOREIGN KEY ("closedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSession" ADD CONSTRAINT "PosSession_currentOperatorEmployeeId_fkey" FOREIGN KEY ("currentOperatorEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PosSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PosSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_terminalConfigId_fkey" FOREIGN KEY ("terminalConfigId") REFERENCES "PosTerminalConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "RestaurantTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_operatorEmployeeId_fkey" FOREIGN KEY ("operatorEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_pricelistId_fkey" FOREIGN KEY ("pricelistId") REFERENCES "Pricelist"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_fiscalPositionId_fkey" FOREIGN KEY ("fiscalPositionId") REFERENCES "FiscalPosition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_refundedOrderId_fkey" FOREIGN KEY ("refundedOrderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_splitParentOrderId_fkey" FOREIGN KEY ("splitParentOrderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_allergyAckByEmployeeId_fkey" FOREIGN KEY ("allergyAckByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderCourse" ADD CONSTRAINT "OrderCourse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderCourse" ADD CONSTRAINT "OrderCourse_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "MenuItemVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_orderCourseId_fkey" FOREIGN KEY ("orderCourseId") REFERENCES "OrderCourse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_comboParentLineId_fkey" FOREIGN KEY ("comboParentLineId") REFERENCES "PosOrderLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_refundedOrderLineId_fkey" FOREIGN KEY ("refundedOrderLineId") REFERENCES "PosOrderLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepOrder" ADD CONSTRAINT "PrepOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepOrder" ADD CONSTRAINT "PrepOrder_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepOrder" ADD CONSTRAINT "PrepOrder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepOrder" ADD CONSTRAINT "PrepOrder_sentByEmployeeId_fkey" FOREIGN KEY ("sentByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepLine" ADD CONSTRAINT "PrepLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepLine" ADD CONSTRAINT "PrepLine_prepOrderId_fkey" FOREIGN KEY ("prepOrderId") REFERENCES "PrepOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrepLine" ADD CONSTRAINT "PrepLine_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "PosOrderLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PosSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethodConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenPrinter" ADD CONSTRAINT "KitchenPrinter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenPrinter" ADD CONSTRAINT "KitchenPrinter_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "KitchenPrinter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Partial unique index: at most 1 non-CLOSED session per POS terminal
CREATE UNIQUE INDEX "PosSession_one_open_per_terminal_key"
  ON "PosSession"("terminalConfigId")
  WHERE "state" <> 'CLOSED';

-- Ensure dolphin_app has CRUD grants on all newly created tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dolphin_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dolphin_app;

-- Row-Level Security: Tax
ALTER TABLE "Tax" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tax" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tax_tenant_isolation" ON "Tax"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: FiscalPosition
ALTER TABLE "FiscalPosition" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FiscalPosition" FORCE ROW LEVEL SECURITY;
CREATE POLICY "fiscal_position_tenant_isolation" ON "FiscalPosition"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: FiscalPositionTaxMap
ALTER TABLE "FiscalPositionTaxMap" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FiscalPositionTaxMap" FORCE ROW LEVEL SECURITY;
CREATE POLICY "fiscal_position_tax_map_tenant_isolation" ON "FiscalPositionTaxMap"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: Pricelist
ALTER TABLE "Pricelist" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Pricelist" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pricelist_tenant_isolation" ON "Pricelist"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PricelistRule
ALTER TABLE "PricelistRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PricelistRule" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pricelist_rule_tenant_isolation" ON "PricelistRule"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: MenuCategory
ALTER TABLE "MenuCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuCategory" FORCE ROW LEVEL SECURITY;
CREATE POLICY "menu_category_tenant_isolation" ON "MenuCategory"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: MenuItem
ALTER TABLE "MenuItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuItem" FORCE ROW LEVEL SECURITY;
CREATE POLICY "menu_item_tenant_isolation" ON "MenuItem"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: MenuItemTax
ALTER TABLE "MenuItemTax" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuItemTax" FORCE ROW LEVEL SECURITY;
CREATE POLICY "menu_item_tax_tenant_isolation" ON "MenuItemTax"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: MenuItemVariant
ALTER TABLE "MenuItemVariant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuItemVariant" FORCE ROW LEVEL SECURITY;
CREATE POLICY "menu_item_variant_tenant_isolation" ON "MenuItemVariant"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ModifierGroup
ALTER TABLE "ModifierGroup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ModifierGroup" FORCE ROW LEVEL SECURITY;
CREATE POLICY "modifier_group_tenant_isolation" ON "ModifierGroup"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ModifierOption
ALTER TABLE "ModifierOption" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ModifierOption" FORCE ROW LEVEL SECURITY;
CREATE POLICY "modifier_option_tenant_isolation" ON "ModifierOption"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: MenuItemModifierGroup
ALTER TABLE "MenuItemModifierGroup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuItemModifierGroup" FORCE ROW LEVEL SECURITY;
CREATE POLICY "menu_item_modifier_group_tenant_isolation" ON "MenuItemModifierGroup"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ComboGroup
ALTER TABLE "ComboGroup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ComboGroup" FORCE ROW LEVEL SECURITY;
CREATE POLICY "combo_group_tenant_isolation" ON "ComboGroup"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ComboItem
ALTER TABLE "ComboItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ComboItem" FORCE ROW LEVEL SECURITY;
CREATE POLICY "combo_item_tenant_isolation" ON "ComboItem"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ItemSnooze
ALTER TABLE "ItemSnooze" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ItemSnooze" FORCE ROW LEVEL SECURITY;
CREATE POLICY "item_snooze_tenant_isolation" ON "ItemSnooze"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: RestaurantFloor
ALTER TABLE "RestaurantFloor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RestaurantFloor" FORCE ROW LEVEL SECURITY;
CREATE POLICY "restaurant_floor_tenant_isolation" ON "RestaurantFloor"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: RestaurantTable
ALTER TABLE "RestaurantTable" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RestaurantTable" FORCE ROW LEVEL SECURITY;
CREATE POLICY "restaurant_table_tenant_isolation" ON "RestaurantTable"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: CourseTemplate
ALTER TABLE "CourseTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CourseTemplate" FORCE ROW LEVEL SECURITY;
CREATE POLICY "course_template_tenant_isolation" ON "CourseTemplate"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PosTerminalConfig
ALTER TABLE "PosTerminalConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PosTerminalConfig" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pos_terminal_config_tenant_isolation" ON "PosTerminalConfig"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PaymentMethodConfig
ALTER TABLE "PaymentMethodConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PaymentMethodConfig" FORCE ROW LEVEL SECURITY;
CREATE POLICY "payment_method_config_tenant_isolation" ON "PaymentMethodConfig"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PosSession
ALTER TABLE "PosSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PosSession" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pos_session_tenant_isolation" ON "PosSession"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: CashMovement
ALTER TABLE "CashMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CashMovement" FORCE ROW LEVEL SECURITY;
CREATE POLICY "cash_movement_tenant_isolation" ON "CashMovement"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PosOrder
ALTER TABLE "PosOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PosOrder" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pos_order_tenant_isolation" ON "PosOrder"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: OrderCourse
ALTER TABLE "OrderCourse" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderCourse" FORCE ROW LEVEL SECURITY;
CREATE POLICY "order_course_tenant_isolation" ON "OrderCourse"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PosOrderLine
ALTER TABLE "PosOrderLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PosOrderLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pos_order_line_tenant_isolation" ON "PosOrderLine"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PrepOrder
ALTER TABLE "PrepOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrepOrder" FORCE ROW LEVEL SECURITY;
CREATE POLICY "prep_order_tenant_isolation" ON "PrepOrder"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PrepLine
ALTER TABLE "PrepLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrepLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "prep_line_tenant_isolation" ON "PrepLine"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: OrderPayment
ALTER TABLE "OrderPayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderPayment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "order_payment_tenant_isolation" ON "OrderPayment"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: KitchenPrinter
ALTER TABLE "KitchenPrinter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KitchenPrinter" FORCE ROW LEVEL SECURITY;
CREATE POLICY "kitchen_printer_tenant_isolation" ON "KitchenPrinter"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PrintJob
ALTER TABLE "PrintJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrintJob" FORCE ROW LEVEL SECURITY;
CREATE POLICY "print_job_tenant_isolation" ON "PrintJob"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));
