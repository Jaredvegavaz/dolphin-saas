-- CreateEnum
CREATE TYPE "KitchenWorkMode" AS ENUM ('TEAM', 'TEAM_NAMED');

-- CreateEnum
CREATE TYPE "DishEventType" AS ENUM ('SENT', 'STARTED', 'READY', 'DELIVERED', 'REOPENED', 'CANCELLED');

-- AlterTable
ALTER TABLE "KitchenStation" ADD COLUMN     "workMode" "KitchenWorkMode" NOT NULL DEFAULT 'TEAM';

-- AlterTable
ALTER TABLE "PosOrderLine" ADD COLUMN     "deliveredQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
ADD COLUMN     "unitCostCents" INTEGER;

-- CreateTable
CREATE TABLE "DishEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "orderLineId" TEXT NOT NULL,
    "type" "DishEventType" NOT NULL,
    "qty" INTEGER NOT NULL,
    "employeeId" TEXT,
    "recordedByEmployeeId" TEXT,
    "recordedByUserId" TEXT,
    "stationId" TEXT,
    "stationName" TEXT,
    "workMode" "KitchenWorkMode",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DishEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DishEvent_organizationId_locationId_createdAt_idx" ON "DishEvent"("organizationId", "locationId", "createdAt");

-- CreateIndex
CREATE INDEX "DishEvent_orderLineId_createdAt_idx" ON "DishEvent"("orderLineId", "createdAt");

-- CreateIndex
CREATE INDEX "DishEvent_employeeId_createdAt_idx" ON "DishEvent"("employeeId", "createdAt");

-- CreateIndex
CREATE INDEX "DishEvent_stationId_idx" ON "DishEvent"("stationId");

-- AddForeignKey
ALTER TABLE "DishEvent" ADD CONSTRAINT "DishEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishEvent" ADD CONSTRAINT "DishEvent_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishEvent" ADD CONSTRAINT "DishEvent_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "PosOrderLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishEvent" ADD CONSTRAINT "DishEvent_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishEvent" ADD CONSTRAINT "DishEvent_recordedByEmployeeId_fkey" FOREIGN KEY ("recordedByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishEvent" ADD CONSTRAINT "DishEvent_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishEvent" ADD CONSTRAINT "DishEvent_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "KitchenStation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

GRANT SELECT, INSERT, UPDATE, DELETE ON "DishEvent" TO dolphin_app;

-- Row-Level Security: DishEvent
ALTER TABLE "DishEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dish_event_tenant_isolation" ON "DishEvent"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Everything already delivered stays delivered, so a later delivery only counts the new units.
UPDATE "PosOrderLine" SET "deliveredQty" = "qty" WHERE "kdsItemStatus" = 'DELIVERED' AND "qty" > 0;

-- Keeps what a dish cost on the day it was sold. A refund keeps the cost of the original sale.
CREATE OR REPLACE FUNCTION dolphin_snapshot_line_cost() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."unitCostCents" IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NEW."refundedOrderLineId" IS NOT NULL THEN
    SELECT "unitCostCents" INTO NEW."unitCostCents"
      FROM "PosOrderLine" WHERE "id" = NEW."refundedOrderLineId";
  ELSE
    SELECT NULLIF("costCents", 0) INTO NEW."unitCostCents"
      FROM "MenuItem" WHERE "id" = NEW."menuItemId";
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "PosOrderLine_cost" BEFORE INSERT ON "PosOrderLine"
  FOR EACH ROW EXECUTE FUNCTION dolphin_snapshot_line_cost();
