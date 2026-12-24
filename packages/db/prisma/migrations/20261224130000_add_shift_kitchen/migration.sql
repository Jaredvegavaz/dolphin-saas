-- AlterTable
ALTER TABLE "ShiftAssignment" ADD COLUMN     "kitchenStationId" TEXT;

-- CreateIndex
CREATE INDEX "ShiftAssignment_kitchenStationId_idx" ON "ShiftAssignment"("kitchenStationId");

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_kitchenStationId_fkey" FOREIGN KEY ("kitchenStationId") REFERENCES "KitchenStation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
