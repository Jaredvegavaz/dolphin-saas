-- CreateIndex
CREATE INDEX "PosOrder_locationId_paidAt_idx" ON "PosOrder"("locationId", "paidAt");
