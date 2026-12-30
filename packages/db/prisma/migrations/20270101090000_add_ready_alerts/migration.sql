-- CreateEnum
CREATE TYPE "ReadyAlertAudience" AS ENUM ('TABLE_WAITER', 'ALL_WAITERS', 'OFF');

-- AlterTable
ALTER TABLE "Location" ADD COLUMN     "readyAlertAudience" "ReadyAlertAudience" NOT NULL DEFAULT 'TABLE_WAITER';

-- CreateTable
CREATE TABLE "ReadyAlertDevice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "employeeId" TEXT,
    "userId" TEXT,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReadyAlertDevice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReadyAlertDevice_locationId_lastSeenAt_idx" ON "ReadyAlertDevice"("locationId", "lastSeenAt");

-- CreateIndex
CREATE INDEX "ReadyAlertDevice_employeeId_idx" ON "ReadyAlertDevice"("employeeId");

-- CreateIndex
CREATE INDEX "ReadyAlertDevice_userId_idx" ON "ReadyAlertDevice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ReadyAlertDevice_organizationId_endpoint_key" ON "ReadyAlertDevice"("organizationId", "endpoint");

-- AddForeignKey
ALTER TABLE "ReadyAlertDevice" ADD CONSTRAINT "ReadyAlertDevice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadyAlertDevice" ADD CONSTRAINT "ReadyAlertDevice_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadyAlertDevice" ADD CONSTRAINT "ReadyAlertDevice_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadyAlertDevice" ADD CONSTRAINT "ReadyAlertDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

GRANT SELECT, INSERT, UPDATE, DELETE ON "ReadyAlertDevice" TO dolphin_app;

-- Row-Level Security: ReadyAlertDevice
ALTER TABLE "ReadyAlertDevice" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ready_alert_device_tenant_isolation" ON "ReadyAlertDevice"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));
