-- AlterEnum
ALTER TYPE "CashMovementType" ADD VALUE 'BETWEEN_SHIFTS' AFTER 'OPENING_DIFF';

-- CreateEnum
CREATE TYPE "OrderAdjustmentKind" AS ENUM ('DISH_VOID', 'ACCOUNT_VOID', 'DISCOUNT', 'REFUND', 'PAYMENT_METHOD');

-- AlterTable
ALTER TABLE "PosTerminalConfig" ADD COLUMN     "maxSoloDiscountBps" INTEGER NOT NULL DEFAULT 1000,
ADD COLUMN     "voidNeedsManager" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "OrderAdjustment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderLineId" TEXT,
    "refundOrderId" TEXT,
    "kind" "OrderAdjustmentKind" NOT NULL,
    "description" TEXT,
    "amountCents" INTEGER NOT NULL,
    "discountBps" INTEGER,
    "wasCooked" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "employeeId" TEXT,
    "userId" TEXT,
    "approvedByEmployeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrderAdjustment_refundOrderId_key" ON "OrderAdjustment"("refundOrderId");

-- CreateIndex
CREATE INDEX "OrderAdjustment_organizationId_idx" ON "OrderAdjustment"("organizationId");

-- CreateIndex
CREATE INDEX "OrderAdjustment_locationId_createdAt_idx" ON "OrderAdjustment"("locationId", "createdAt");

-- CreateIndex
CREATE INDEX "OrderAdjustment_orderId_idx" ON "OrderAdjustment"("orderId");

-- CreateIndex
CREATE INDEX "OrderAdjustment_orderLineId_idx" ON "OrderAdjustment"("orderLineId");

-- CreateIndex
CREATE INDEX "OrderAdjustment_employeeId_idx" ON "OrderAdjustment"("employeeId");

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "PosOrderLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_refundOrderId_fkey" FOREIGN KEY ("refundOrderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdjustment" ADD CONSTRAINT "OrderAdjustment_approvedByEmployeeId_fkey" FOREIGN KEY ("approvedByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;


GRANT SELECT, INSERT, UPDATE, DELETE ON "OrderAdjustment" TO dolphin_app;

-- Row-Level Security: OrderAdjustment
ALTER TABLE "OrderAdjustment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "order_adjustment_tenant_isolation" ON "OrderAdjustment"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));
