-- CreateEnum
CREATE TYPE "PacProvider" AS ENUM ('FACTURAMA', 'SW_SAPIEN', 'SANDBOX');

-- CreateEnum
CREATE TYPE "LedgerAccountType" AS ENUM ('ASSET_RECEIVABLE', 'ASSET_CASH', 'ASSET_CURRENT', 'LIABILITY_PAYABLE', 'LIABILITY_CURRENT', 'EQUITY', 'INCOME', 'INCOME_OTHER', 'EXPENSE', 'EXPENSE_COGS');

-- CreateEnum
CREATE TYPE "AccountNormalSide" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "JournalType" AS ENUM ('SALE', 'PURCHASE', 'CASH', 'BANK', 'GENERAL');

-- CreateEnum
CREATE TYPE "AccountMoveType" AS ENUM ('ENTRY', 'OUT_INVOICE', 'OUT_REFUND', 'IN_INVOICE', 'EXPENSE_REPORT');

-- CreateEnum
CREATE TYPE "AccountMoveState" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ExpensePaidBy" AS ENUM ('COMPANY_CASH_DRAWER', 'COMPANY_BANK', 'EMPLOYEE_REIMBURSE');

-- CreateEnum
CREATE TYPE "ExpenseClaimState" AS ENUM ('DRAFT', 'APPROVED', 'POSTED', 'REIMBURSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CfdiType" AS ENUM ('I', 'E', 'P');

-- CreateEnum
CREATE TYPE "CfdiMetodoPago" AS ENUM ('PUE', 'PPD');

-- CreateEnum
CREATE TYPE "CfdiStatus" AS ENUM ('DRAFT', 'STAMPING', 'STAMPED', 'CANCELLING', 'CANCELLED', 'ERROR');

-- CreateEnum
CREATE TYPE "ShiftAssignmentStatus" AS ENUM ('SCHEDULED', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AttendanceCheckInMode" AS ENUM ('KIOSK_PIN', 'POS_TERMINAL', 'MANUAL');

-- CreateEnum
CREATE TYPE "AttendanceCheckOutMode" AS ENUM ('KIOSK_PIN', 'POS_TERMINAL', 'MANUAL', 'AUTO_CHECKOUT');

-- CreateEnum
CREATE TYPE "AttendanceRecordState" AS ENUM ('OPEN', 'DRAFT', 'VALIDATED', 'REFUSED');

-- CreateEnum
CREATE TYPE "PayrollExportStatus" AS ENUM ('DRAFT', 'LOCKED', 'EXPORTED');

-- CreateTable
CREATE TABLE "FiscalConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "rfc" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "regimenFiscal" TEXT NOT NULL,
    "expeditionZip" TEXT NOT NULL,
    "pacProvider" "PacProvider" NOT NULL DEFAULT 'SANDBOX',
    "pacSandboxMode" BOOLEAN NOT NULL DEFAULT true,
    "pacApiUser" TEXT,
    "pacCredentialRef" TEXT,
    "defaultSerie" TEXT NOT NULL DEFAULT 'A',
    "nextFolio" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FiscalConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerAccount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "satGroupCode" TEXT,
    "name" TEXT NOT NULL,
    "accountType" "LedgerAccountType" NOT NULL,
    "normalSide" "AccountNormalSide" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Journal" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "JournalType" NOT NULL,
    "sequencePrefix" TEXT NOT NULL,
    "nextSequence" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Journal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountMove" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "journalId" TEXT NOT NULL,
    "moveNumber" TEXT NOT NULL,
    "ref" TEXT,
    "moveType" "AccountMoveType" NOT NULL,
    "state" "AccountMoveState" NOT NULL DEFAULT 'POSTED',
    "date" TIMESTAMP(3) NOT NULL,
    "amountUntaxedCents" INTEGER NOT NULL,
    "amountTaxCents" INTEGER NOT NULL,
    "amountTotalCents" INTEGER NOT NULL,
    "posSessionId" TEXT,
    "notes" TEXT,
    "postedAt" TIMESTAMP(3),
    "postedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountMoveLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "moveId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "debitCents" INTEGER NOT NULL DEFAULT 0,
    "creditCents" INTEGER NOT NULL DEFAULT 0,
    "balanceCents" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountMoveLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseClaim" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "employeeId" TEXT,
    "categoryAccountCode" TEXT NOT NULL,
    "supplierName" TEXT,
    "supplierRfc" TEXT,
    "description" TEXT NOT NULL,
    "expenseDate" TIMESTAMP(3) NOT NULL,
    "amountUntaxedCents" INTEGER NOT NULL,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "amountTotalCents" INTEGER NOT NULL,
    "paidBy" "ExpensePaidBy" NOT NULL,
    "hasCfdi" BOOLEAN NOT NULL DEFAULT false,
    "cfdiUuid" TEXT,
    "state" "ExpenseClaimState" NOT NULL DEFAULT 'POSTED',
    "moveId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerFiscalProfile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT,
    "rfc" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "regimenFiscal" TEXT NOT NULL,
    "fiscalZip" TEXT NOT NULL,
    "defaultUsoCfdi" TEXT NOT NULL DEFAULT 'G03',
    "emailForCfdi" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerFiscalProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CfdiDocument" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "posOrderId" TEXT,
    "isGlobalInvoice" BOOLEAN NOT NULL DEFAULT false,
    "globalPeriodicity" TEXT,
    "globalMonth" TEXT,
    "globalYear" INTEGER,
    "cfdiType" "CfdiType" NOT NULL DEFAULT 'I',
    "serie" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "issuerRfc" TEXT NOT NULL,
    "receiverRfc" TEXT NOT NULL,
    "receiverName" TEXT NOT NULL,
    "receiverZip" TEXT NOT NULL,
    "receiverRegimen" TEXT NOT NULL,
    "usoCfdi" TEXT NOT NULL,
    "formaPago" TEXT NOT NULL,
    "metodoPago" "CfdiMetodoPago" NOT NULL DEFAULT 'PUE',
    "subtotalCents" INTEGER NOT NULL,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "totalTaxesCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "pacProvider" TEXT NOT NULL,
    "pacInvoiceId" TEXT,
    "satUuid" TEXT,
    "status" "CfdiStatus" NOT NULL DEFAULT 'DRAFT',
    "cancellationReason" TEXT,
    "xmlPayload" TEXT,
    "lastPacError" TEXT,
    "stampedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CfdiDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CfdiGlobalIncludedOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "cfdiDocumentId" TEXT NOT NULL,
    "posOrderId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CfdiGlobalIncludedOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfInvoiceToken" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "posOrderId" TEXT NOT NULL,
    "ticketCode" TEXT NOT NULL,
    "pinCode" TEXT NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedCfdiId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SelfInvoiceToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftSchedule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTimeHHMM" TEXT NOT NULL,
    "endTimeHHMM" TEXT NOT NULL,
    "unpaidBreakMinutes" INTEGER NOT NULL DEFAULT 30,
    "daysOfWeek" INTEGER[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShiftSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftAssignment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "scheduleId" TEXT,
    "shiftDate" TIMESTAMP(3) NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "unpaidBreakMinutes" INTEGER NOT NULL DEFAULT 30,
    "status" "ShiftAssignmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShiftAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "shiftAssignmentId" TEXT,
    "workDate" TIMESTAMP(3) NOT NULL,
    "checkInAt" TIMESTAMP(3) NOT NULL,
    "checkOutAt" TIMESTAMP(3),
    "breakMinutes" INTEGER NOT NULL DEFAULT 0,
    "workedMinutes" INTEGER NOT NULL DEFAULT 0,
    "regularMinutes" INTEGER NOT NULL DEFAULT 0,
    "overtimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "inMode" "AttendanceCheckInMode" NOT NULL DEFAULT 'KIOSK_PIN',
    "outMode" "AttendanceCheckOutMode",
    "state" "AttendanceRecordState" NOT NULL DEFAULT 'OPEN',
    "validatedByUserId" TEXT,
    "validatedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollExportBatch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" "PayrollExportStatus" NOT NULL DEFAULT 'EXPORTED',
    "totalRegularMinutes" INTEGER NOT NULL,
    "totalOvertimeMinutes" INTEGER NOT NULL,
    "totalGrossEstimateCents" INTEGER NOT NULL,
    "totalReportedTipsCents" INTEGER NOT NULL,
    "exportedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollExportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FiscalConfig_organizationId_key" ON "FiscalConfig"("organizationId");

-- CreateIndex
CREATE INDEX "LedgerAccount_organizationId_idx" ON "LedgerAccount"("organizationId");

-- CreateIndex
CREATE INDEX "LedgerAccount_organizationId_accountType_isActive_idx" ON "LedgerAccount"("organizationId", "accountType", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_organizationId_code_key" ON "LedgerAccount"("organizationId", "code");

-- CreateIndex
CREATE INDEX "Journal_organizationId_idx" ON "Journal"("organizationId");

-- CreateIndex
CREATE INDEX "Journal_organizationId_locationId_idx" ON "Journal"("organizationId", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "Journal_organizationId_code_key" ON "Journal"("organizationId", "code");

-- CreateIndex
CREATE INDEX "AccountMove_organizationId_idx" ON "AccountMove"("organizationId");

-- CreateIndex
CREATE INDEX "AccountMove_organizationId_locationId_date_idx" ON "AccountMove"("organizationId", "locationId", "date");

-- CreateIndex
CREATE INDEX "AccountMove_journalId_idx" ON "AccountMove"("journalId");

-- CreateIndex
CREATE INDEX "AccountMove_posSessionId_idx" ON "AccountMove"("posSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "AccountMove_organizationId_moveNumber_key" ON "AccountMove"("organizationId", "moveNumber");

-- CreateIndex
CREATE INDEX "AccountMoveLine_organizationId_idx" ON "AccountMoveLine"("organizationId");

-- CreateIndex
CREATE INDEX "AccountMoveLine_organizationId_locationId_idx" ON "AccountMoveLine"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "AccountMoveLine_moveId_idx" ON "AccountMoveLine"("moveId");

-- CreateIndex
CREATE INDEX "AccountMoveLine_accountId_idx" ON "AccountMoveLine"("accountId");

-- CreateIndex
CREATE INDEX "ExpenseClaim_organizationId_idx" ON "ExpenseClaim"("organizationId");

-- CreateIndex
CREATE INDEX "ExpenseClaim_organizationId_locationId_expenseDate_idx" ON "ExpenseClaim"("organizationId", "locationId", "expenseDate");

-- CreateIndex
CREATE INDEX "ExpenseClaim_employeeId_idx" ON "ExpenseClaim"("employeeId");

-- CreateIndex
CREATE INDEX "ExpenseClaim_moveId_idx" ON "ExpenseClaim"("moveId");

-- CreateIndex
CREATE INDEX "CustomerFiscalProfile_organizationId_idx" ON "CustomerFiscalProfile"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerFiscalProfile_organizationId_rfc_idx" ON "CustomerFiscalProfile"("organizationId", "rfc");

-- CreateIndex
CREATE INDEX "CustomerFiscalProfile_customerId_idx" ON "CustomerFiscalProfile"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "CfdiDocument_satUuid_key" ON "CfdiDocument"("satUuid");

-- CreateIndex
CREATE INDEX "CfdiDocument_organizationId_idx" ON "CfdiDocument"("organizationId");

-- CreateIndex
CREATE INDEX "CfdiDocument_organizationId_locationId_status_idx" ON "CfdiDocument"("organizationId", "locationId", "status");

-- CreateIndex
CREATE INDEX "CfdiDocument_organizationId_serie_folio_idx" ON "CfdiDocument"("organizationId", "serie", "folio");

-- CreateIndex
CREATE INDEX "CfdiDocument_posOrderId_idx" ON "CfdiDocument"("posOrderId");

-- CreateIndex
CREATE INDEX "CfdiDocument_receiverRfc_idx" ON "CfdiDocument"("receiverRfc");

-- CreateIndex
CREATE UNIQUE INDEX "CfdiGlobalIncludedOrder_posOrderId_key" ON "CfdiGlobalIncludedOrder"("posOrderId");

-- CreateIndex
CREATE INDEX "CfdiGlobalIncludedOrder_organizationId_idx" ON "CfdiGlobalIncludedOrder"("organizationId");

-- CreateIndex
CREATE INDEX "CfdiGlobalIncludedOrder_cfdiDocumentId_idx" ON "CfdiGlobalIncludedOrder"("cfdiDocumentId");

-- CreateIndex
CREATE UNIQUE INDEX "SelfInvoiceToken_posOrderId_key" ON "SelfInvoiceToken"("posOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "SelfInvoiceToken_ticketCode_key" ON "SelfInvoiceToken"("ticketCode");

-- CreateIndex
CREATE INDEX "SelfInvoiceToken_organizationId_idx" ON "SelfInvoiceToken"("organizationId");

-- CreateIndex
CREATE INDEX "SelfInvoiceToken_organizationId_locationId_idx" ON "SelfInvoiceToken"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "SelfInvoiceToken_claimedCfdiId_idx" ON "SelfInvoiceToken"("claimedCfdiId");

-- CreateIndex
CREATE INDEX "SelfInvoiceToken_expiresAt_idx" ON "SelfInvoiceToken"("expiresAt");

-- CreateIndex
CREATE INDEX "ShiftSchedule_organizationId_idx" ON "ShiftSchedule"("organizationId");

-- CreateIndex
CREATE INDEX "ShiftSchedule_organizationId_locationId_isActive_idx" ON "ShiftSchedule"("organizationId", "locationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ShiftSchedule_organizationId_locationId_name_key" ON "ShiftSchedule"("organizationId", "locationId", "name");

-- CreateIndex
CREATE INDEX "ShiftAssignment_organizationId_idx" ON "ShiftAssignment"("organizationId");

-- CreateIndex
CREATE INDEX "ShiftAssignment_organizationId_locationId_shiftDate_idx" ON "ShiftAssignment"("organizationId", "locationId", "shiftDate");

-- CreateIndex
CREATE INDEX "ShiftAssignment_employeeId_shiftDate_idx" ON "ShiftAssignment"("employeeId", "shiftDate");

-- CreateIndex
CREATE INDEX "ShiftAssignment_scheduleId_idx" ON "ShiftAssignment"("scheduleId");

-- CreateIndex
CREATE INDEX "AttendanceRecord_organizationId_idx" ON "AttendanceRecord"("organizationId");

-- CreateIndex
CREATE INDEX "AttendanceRecord_organizationId_locationId_workDate_idx" ON "AttendanceRecord"("organizationId", "locationId", "workDate");

-- CreateIndex
CREATE INDEX "AttendanceRecord_employeeId_workDate_idx" ON "AttendanceRecord"("employeeId", "workDate");

-- CreateIndex
CREATE INDEX "AttendanceRecord_employeeId_state_idx" ON "AttendanceRecord"("employeeId", "state");

-- CreateIndex
CREATE INDEX "AttendanceRecord_shiftAssignmentId_idx" ON "AttendanceRecord"("shiftAssignmentId");

-- CreateIndex
CREATE INDEX "PayrollExportBatch_organizationId_idx" ON "PayrollExportBatch"("organizationId");

-- CreateIndex
CREATE INDEX "PayrollExportBatch_organizationId_locationId_periodStart_pe_idx" ON "PayrollExportBatch"("organizationId", "locationId", "periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "PayrollExportBatch_exportedByUserId_idx" ON "PayrollExportBatch"("exportedByUserId");

-- AddForeignKey
ALTER TABLE "FiscalConfig" ADD CONSTRAINT "FiscalConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMove" ADD CONSTRAINT "AccountMove_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMove" ADD CONSTRAINT "AccountMove_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMove" ADD CONSTRAINT "AccountMove_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "Journal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMove" ADD CONSTRAINT "AccountMove_posSessionId_fkey" FOREIGN KEY ("posSessionId") REFERENCES "PosSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMove" ADD CONSTRAINT "AccountMove_postedByUserId_fkey" FOREIGN KEY ("postedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMoveLine" ADD CONSTRAINT "AccountMoveLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMoveLine" ADD CONSTRAINT "AccountMoveLine_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMoveLine" ADD CONSTRAINT "AccountMoveLine_moveId_fkey" FOREIGN KEY ("moveId") REFERENCES "AccountMove"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountMoveLine" ADD CONSTRAINT "AccountMoveLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseClaim" ADD CONSTRAINT "ExpenseClaim_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseClaim" ADD CONSTRAINT "ExpenseClaim_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseClaim" ADD CONSTRAINT "ExpenseClaim_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseClaim" ADD CONSTRAINT "ExpenseClaim_moveId_fkey" FOREIGN KEY ("moveId") REFERENCES "AccountMove"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseClaim" ADD CONSTRAINT "ExpenseClaim_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerFiscalProfile" ADD CONSTRAINT "CustomerFiscalProfile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerFiscalProfile" ADD CONSTRAINT "CustomerFiscalProfile_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CfdiDocument" ADD CONSTRAINT "CfdiDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CfdiDocument" ADD CONSTRAINT "CfdiDocument_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CfdiDocument" ADD CONSTRAINT "CfdiDocument_posOrderId_fkey" FOREIGN KEY ("posOrderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CfdiGlobalIncludedOrder" ADD CONSTRAINT "CfdiGlobalIncludedOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CfdiGlobalIncludedOrder" ADD CONSTRAINT "CfdiGlobalIncludedOrder_cfdiDocumentId_fkey" FOREIGN KEY ("cfdiDocumentId") REFERENCES "CfdiDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CfdiGlobalIncludedOrder" ADD CONSTRAINT "CfdiGlobalIncludedOrder_posOrderId_fkey" FOREIGN KEY ("posOrderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfInvoiceToken" ADD CONSTRAINT "SelfInvoiceToken_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfInvoiceToken" ADD CONSTRAINT "SelfInvoiceToken_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfInvoiceToken" ADD CONSTRAINT "SelfInvoiceToken_posOrderId_fkey" FOREIGN KEY ("posOrderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfInvoiceToken" ADD CONSTRAINT "SelfInvoiceToken_claimedCfdiId_fkey" FOREIGN KEY ("claimedCfdiId") REFERENCES "CfdiDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSchedule" ADD CONSTRAINT "ShiftSchedule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSchedule" ADD CONSTRAINT "ShiftSchedule_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ShiftSchedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_shiftAssignmentId_fkey" FOREIGN KEY ("shiftAssignmentId") REFERENCES "ShiftAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_validatedByUserId_fkey" FOREIGN KEY ("validatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollExportBatch" ADD CONSTRAINT "PayrollExportBatch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollExportBatch" ADD CONSTRAINT "PayrollExportBatch_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollExportBatch" ADD CONSTRAINT "PayrollExportBatch_exportedByUserId_fkey" FOREIGN KEY ("exportedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Ensure dolphin_app has CRUD grants on all newly created tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dolphin_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dolphin_app;

-- Row-Level Security: FiscalConfig
ALTER TABLE "FiscalConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FiscalConfig" FORCE ROW LEVEL SECURITY;
CREATE POLICY "fiscal_config_tenant_isolation" ON "FiscalConfig"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: LedgerAccount
ALTER TABLE "LedgerAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LedgerAccount" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ledger_account_tenant_isolation" ON "LedgerAccount"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: Journal
ALTER TABLE "Journal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Journal" FORCE ROW LEVEL SECURITY;
CREATE POLICY "journal_tenant_isolation" ON "Journal"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: AccountMove
ALTER TABLE "AccountMove" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountMove" FORCE ROW LEVEL SECURITY;
CREATE POLICY "account_move_tenant_isolation" ON "AccountMove"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: AccountMoveLine
ALTER TABLE "AccountMoveLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountMoveLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "account_move_line_tenant_isolation" ON "AccountMoveLine"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ExpenseClaim
ALTER TABLE "ExpenseClaim" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExpenseClaim" FORCE ROW LEVEL SECURITY;
CREATE POLICY "expense_claim_tenant_isolation" ON "ExpenseClaim"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: CustomerFiscalProfile
ALTER TABLE "CustomerFiscalProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerFiscalProfile" FORCE ROW LEVEL SECURITY;
CREATE POLICY "customer_fiscal_profile_tenant_isolation" ON "CustomerFiscalProfile"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: CfdiDocument
ALTER TABLE "CfdiDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CfdiDocument" FORCE ROW LEVEL SECURITY;
CREATE POLICY "cfdi_document_tenant_isolation" ON "CfdiDocument"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: CfdiGlobalIncludedOrder
ALTER TABLE "CfdiGlobalIncludedOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CfdiGlobalIncludedOrder" FORCE ROW LEVEL SECURITY;
CREATE POLICY "cfdi_global_included_order_tenant_isolation" ON "CfdiGlobalIncludedOrder"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: SelfInvoiceToken
ALTER TABLE "SelfInvoiceToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SelfInvoiceToken" FORCE ROW LEVEL SECURITY;
CREATE POLICY "self_invoice_token_tenant_isolation" ON "SelfInvoiceToken"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ShiftSchedule
ALTER TABLE "ShiftSchedule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShiftSchedule" FORCE ROW LEVEL SECURITY;
CREATE POLICY "shift_schedule_tenant_isolation" ON "ShiftSchedule"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: ShiftAssignment
ALTER TABLE "ShiftAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShiftAssignment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "shift_assignment_tenant_isolation" ON "ShiftAssignment"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: AttendanceRecord
ALTER TABLE "AttendanceRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AttendanceRecord" FORCE ROW LEVEL SECURITY;
CREATE POLICY "attendance_record_tenant_isolation" ON "AttendanceRecord"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PayrollExportBatch
ALTER TABLE "PayrollExportBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PayrollExportBatch" FORCE ROW LEVEL SECURITY;
CREATE POLICY "payroll_export_batch_tenant_isolation" ON "PayrollExportBatch"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));
