-- CreateEnum
CREATE TYPE "KdsEventType" AS ENUM ('STARTED_PREP', 'ITEM_PROGRESS', 'ALLERGY_ACK', 'BUMPED_READY', 'RECALLED', 'PING_WAITER', 'WAITER_CLAIMED', 'DELIVERED');

-- CreateEnum
CREATE TYPE "KitchenMessageStatus" AS ENUM ('ACTIVE', 'DISMISSED');

-- AlterTable
ALTER TABLE "PosOrder" ADD COLUMN     "claimedAt" TIMESTAMP(3),
ADD COLUMN     "claimedByEmployeeId" TEXT,
ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "prepStartedAt" TIMESTAMP(3),
ADD COLUMN     "readyAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "OrderKdsEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderLineId" TEXT,
    "eventType" "KdsEventType" NOT NULL,
    "actorEmployeeId" TEXT,
    "actorUserId" TEXT,
    "stationName" TEXT,
    "payloadJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderKdsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KitchenMessage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "orderId" TEXT,
    "tableName" TEXT,
    "message" TEXT NOT NULL,
    "status" "KitchenMessageStatus" NOT NULL DEFAULT 'ACTIVE',
    "sentByEmployeeId" TEXT,
    "sentByName" TEXT NOT NULL,
    "dismissedByEmployeeId" TEXT,
    "dismissedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KitchenMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealtimeEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "entityId" TEXT,
    "payloadJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealtimeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrderKdsEvent_organizationId_locationId_createdAt_idx" ON "OrderKdsEvent"("organizationId", "locationId", "createdAt");

-- CreateIndex
CREATE INDEX "OrderKdsEvent_orderId_createdAt_idx" ON "OrderKdsEvent"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "KitchenMessage_organizationId_locationId_status_createdAt_idx" ON "KitchenMessage"("organizationId", "locationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "RealtimeEvent_organizationId_locationId_channel_createdAt_idx" ON "RealtimeEvent"("organizationId", "locationId", "channel", "createdAt");

-- AddForeignKey
ALTER TABLE "PosOrder" ADD CONSTRAINT "PosOrder_claimedByEmployeeId_fkey" FOREIGN KEY ("claimedByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderKdsEvent" ADD CONSTRAINT "OrderKdsEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderKdsEvent" ADD CONSTRAINT "OrderKdsEvent_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderKdsEvent" ADD CONSTRAINT "OrderKdsEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderKdsEvent" ADD CONSTRAINT "OrderKdsEvent_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "PosOrderLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderKdsEvent" ADD CONSTRAINT "OrderKdsEvent_actorEmployeeId_fkey" FOREIGN KEY ("actorEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderKdsEvent" ADD CONSTRAINT "OrderKdsEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenMessage" ADD CONSTRAINT "KitchenMessage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenMessage" ADD CONSTRAINT "KitchenMessage_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenMessage" ADD CONSTRAINT "KitchenMessage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenMessage" ADD CONSTRAINT "KitchenMessage_sentByEmployeeId_fkey" FOREIGN KEY ("sentByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenMessage" ADD CONSTRAINT "KitchenMessage_dismissedByEmployeeId_fkey" FOREIGN KEY ("dismissedByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealtimeEvent" ADD CONSTRAINT "RealtimeEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealtimeEvent" ADD CONSTRAINT "RealtimeEvent_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ensure dolphin_app has CRUD grants on all newly created tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dolphin_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dolphin_app;

-- Row-Level Security: OrderKdsEvent
ALTER TABLE "OrderKdsEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderKdsEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY "order_kds_event_tenant_isolation" ON "OrderKdsEvent"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: KitchenMessage
ALTER TABLE "KitchenMessage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KitchenMessage" FORCE ROW LEVEL SECURITY;
CREATE POLICY "kitchen_message_tenant_isolation" ON "KitchenMessage"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: RealtimeEvent
ALTER TABLE "RealtimeEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RealtimeEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY "realtime_event_tenant_isolation" ON "RealtimeEvent"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

