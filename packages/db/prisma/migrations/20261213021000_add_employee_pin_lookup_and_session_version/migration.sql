-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "pinLookupHash" TEXT,
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "Employee_organizationId_pinLookupHash_key" ON "Employee"("organizationId", "pinLookupHash");
