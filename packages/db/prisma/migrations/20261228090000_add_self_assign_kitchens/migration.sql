-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DishEventType" ADD VALUE 'TAKEN';
ALTER TYPE "DishEventType" ADD VALUE 'RELEASED';

-- AlterEnum
ALTER TYPE "KitchenWorkMode" ADD VALUE 'SELF_ASSIGN';

-- AlterTable
ALTER TABLE "PosOrderLine" ADD COLUMN     "takenByEmployeeId" TEXT;

-- CreateIndex
CREATE INDEX "PosOrderLine_takenByEmployeeId_idx" ON "PosOrderLine"("takenByEmployeeId");

-- AddForeignKey
ALTER TABLE "PosOrderLine" ADD CONSTRAINT "PosOrderLine_takenByEmployeeId_fkey" FOREIGN KEY ("takenByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

