import { JournalType, PacProvider, type PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createId,
  createPrismaClient,
  DEMO_ORGANIZATION_SLUG,
  getTenantDb,
  seedDemoData,
  TenantIsolationError,
  withTenantTransaction,
} from "../index";
import {
  createFinanceHrFixtures,
  type FinanceHrFixtures,
} from "./helpers/finance-hr-fixtures";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";

const FINANCE_HR_TABLES = [
  "FiscalConfig",
  "LedgerAccount",
  "Journal",
  "AccountMove",
  "AccountMoveLine",
  "ExpenseClaim",
  "CustomerFiscalProfile",
  "CfdiDocument",
  "CfdiGlobalIncludedOrder",
  "SelfInvoiceToken",
  "ShiftSchedule",
  "ShiftAssignment",
  "AttendanceRecord",
  "PayrollExportBatch",
] as const;

type FinanceHrTable = (typeof FINANCE_HR_TABLES)[number];

function tableIdMap(f: FinanceHrFixtures): Record<FinanceHrTable, string> {
  return {
    FiscalConfig: f.fiscalConfigId,
    LedgerAccount: f.ledgerAccountId,
    Journal: f.journalId,
    AccountMove: f.accountMoveId,
    AccountMoveLine: f.accountMoveLineId,
    ExpenseClaim: f.expenseClaimId,
    CustomerFiscalProfile: f.customerFiscalProfileId,
    CfdiDocument: f.cfdiDocumentId,
    CfdiGlobalIncludedOrder: f.cfdiGlobalIncludedOrderId,
    SelfInvoiceToken: f.selfInvoiceTokenId,
    ShiftSchedule: f.shiftScheduleId,
    ShiftAssignment: f.shiftAssignmentId,
    AttendanceRecord: f.attendanceRecordId,
    PayrollExportBatch: f.payrollExportBatchId,
  };
}

describe("Finance, SAT accounting, CFDI 4.0 & HR attendance isolation", () => {
  let testPrisma: PrismaClient;
  const suffixA = createId().slice(0, 8);
  const suffixB = createId().slice(0, 8);
  let tenantA: FinanceHrFixtures;
  let tenantB: FinanceHrFixtures;

  beforeAll(async () => {
    testPrisma = createPrismaClient(TEST_DB_URL);
    tenantA = await createFinanceHrFixtures(testPrisma, `a-${suffixA}`);
    tenantB = await createFinanceHrFixtures(testPrisma, `b-${suffixB}`);
  });

  afterAll(async () => {
    const orgIds = [tenantA?.orgId, tenantB?.orgId].filter(Boolean);
    const userIds = [tenantA?.userId, tenantB?.userId].filter(Boolean);
    if (orgIds.length > 0) {
      await testPrisma.accountMoveLine.deleteMany({
        where: { organizationId: { in: orgIds } },
      });
      await testPrisma.accountMove.deleteMany({
        where: { organizationId: { in: orgIds } },
      });
      await testPrisma.organization.deleteMany({
        where: { id: { in: orgIds } },
      });
    }
    if (userIds.length > 0) {
      await testPrisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
    await testPrisma.$disconnect();
  });

  it("isolates all 14 finance, CFDI & HR models via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: tenantA.orgId }, testPrisma);

    expect((await dbA.fiscalConfig.findMany()).map((r) => r.id)).toEqual([tenantA.fiscalConfigId]);
    expect((await dbA.ledgerAccount.findMany()).map((r) => r.id)).toEqual([tenantA.ledgerAccountId]);
    expect((await dbA.journal.findMany()).map((r) => r.id)).toEqual([tenantA.journalId]);
    expect((await dbA.accountMove.findMany()).map((r) => r.id)).toEqual([tenantA.accountMoveId]);
    expect((await dbA.accountMoveLine.findMany()).map((r) => r.id)).toEqual([tenantA.accountMoveLineId]);
    expect((await dbA.expenseClaim.findMany()).map((r) => r.id)).toEqual([tenantA.expenseClaimId]);
    expect((await dbA.customerFiscalProfile.findMany()).map((r) => r.id)).toEqual([tenantA.customerFiscalProfileId]);
    expect((await dbA.cfdiDocument.findMany()).map((r) => r.id)).toEqual(
      expect.arrayContaining([tenantA.cfdiDocumentId, tenantA.globalCfdiDocumentId]),
    );
    expect((await dbA.cfdiDocument.findMany()).map((r) => r.id)).not.toContain(tenantB.cfdiDocumentId);
    expect((await dbA.cfdiGlobalIncludedOrder.findMany()).map((r) => r.id)).toEqual([tenantA.cfdiGlobalIncludedOrderId]);
    expect((await dbA.selfInvoiceToken.findMany()).map((r) => r.id)).toEqual([tenantA.selfInvoiceTokenId]);
    expect((await dbA.shiftSchedule.findMany()).map((r) => r.id)).toEqual([tenantA.shiftScheduleId]);
    expect((await dbA.shiftAssignment.findMany()).map((r) => r.id)).toEqual([tenantA.shiftAssignmentId]);
    expect((await dbA.attendanceRecord.findMany()).map((r) => r.id)).toEqual([tenantA.attendanceRecordId]);
    expect((await dbA.payrollExportBatch.findMany()).map((r) => r.id)).toEqual([tenantA.payrollExportBatchId]);

    expect(await dbA.fiscalConfig.findUnique({ where: { id: tenantB.fiscalConfigId } })).toBeNull();
    expect(await dbA.accountMove.findUnique({ where: { id: tenantB.accountMoveId } })).toBeNull();
    expect(await dbA.cfdiDocument.findUnique({ where: { id: tenantB.cfdiDocumentId } })).toBeNull();
    expect(await dbA.selfInvoiceToken.findUnique({ where: { id: tenantB.selfInvoiceTokenId } })).toBeNull();
    expect(await dbA.attendanceRecord.findUnique({ where: { id: tenantB.attendanceRecordId } })).toBeNull();

    await expect(
      dbA.fiscalConfig.findUniqueOrThrow({ where: { id: tenantB.fiscalConfigId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.expenseClaim.update({
        where: { id: tenantB.expenseClaimId },
        data: { description: "Hacked" },
      }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.shiftSchedule.update({
        where: { id: tenantB.shiftScheduleId },
        data: { isActive: false },
      }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.payrollExportBatch.delete({ where: { id: tenantB.payrollExportBatchId } }),
    ).rejects.toThrow(TenantIsolationError);

    // Block cross-tenant orgId and cross-branch locationId injection
    await expect(
      dbA.journal.create({
        data: {
          organizationId: tenantB.orgId,
          code: `SPF-${createId().slice(0, 4)}`,
          name: "Spoof Journal",
          type: JournalType.GENERAL,
          sequencePrefix: "SPF/",
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.shiftSchedule.create({
        data: {
          organizationId: tenantA.orgId,
          locationId: tenantB.locId,
          name: `Spoof Shift ${createId()}`,
          startTimeHHMM: "08:00",
          endTimeHHMM: "16:00",
          daysOfWeek: [1, 2, 3],
        },
      }),
    ).rejects.toThrow(TenantIsolationError);
  });

  it("enforces raw SQL PostgreSQL RLS across all 14 finance, CFDI & HR tables", async () => {
    const expectedA = tableIdMap(tenantA);
    const forbiddenB = tableIdMap(tenantB);

    await withTenantTransaction(
      { organizationId: tenantA.orgId, locationId: tenantA.locId },
      async (tx) => {
        for (const table of FINANCE_HR_TABLES) {
          const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            `SELECT id FROM "${table}"`,
          );
          const ids = rows.map((r) => r.id);
          expect(ids).toContain(expectedA[table]);
          expect(ids).not.toContain(forbiddenB[table]);
        }

        expect(
          await tx.$executeRaw`UPDATE "FiscalConfig" SET "rfc" = 'HACK010101000' WHERE "id" = ${tenantB.fiscalConfigId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "AccountMove" SET "notes" = 'RLS' WHERE "id" = ${tenantB.accountMoveId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "CfdiDocument" SET "receiverName" = 'RLS' WHERE "id" = ${tenantB.cfdiDocumentId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "AttendanceRecord" WHERE "id" = ${tenantB.attendanceRecordId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "PayrollExportBatch" WHERE "id" = ${tenantB.payrollExportBatchId}`,
        ).toBe(0);
      },
      testPrisma,
    );

    // Raw SQL INSERT into Tenant B fails RLS WITH CHECK
    await expect(
      withTenantTransaction(
        { organizationId: tenantA.orgId },
        async (tx) => {
          await tx.$executeRaw`
            INSERT INTO "Journal" ("id", "organizationId", "code", "name", "type", "sequencePrefix", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, 'SPFB', 'Spoof Journal', 'GENERAL', 'SPFB/', NOW())
          `;
        },
        testPrisma,
      ),
    ).rejects.toThrow(/row-level security/i);

    await expect(
      withTenantTransaction(
        { organizationId: tenantA.orgId },
        async (tx) => {
          await tx.$executeRaw`
            INSERT INTO "ShiftSchedule" ("id", "organizationId", "locationId", "name", "startTimeHHMM", "endTimeHHMM", "daysOfWeek", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, ${tenantB.locId}, 'Spoof Shift', '08:00', '16:00', ARRAY[1,2]::integer[], NOW())
          `;
        },
        testPrisma,
      ),
    ).rejects.toThrow(/row-level security/i);

    // Fail-closed when app.current_organization_id is unset under dolphin_app
    const visibleWithoutOrg = await testPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE dolphin_app`;
      const fiscalConfigs = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "FiscalConfig"`;
      const moves = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "AccountMove"`;
      const cfdis = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "CfdiDocument"`;
      const tokens = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "SelfInvoiceToken"`;
      const attendance = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "AttendanceRecord"`;
      const batches = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "PayrollExportBatch"`;
      return [...fiscalConfigs, ...moves, ...cfdis, ...tokens, ...attendance, ...batches];
    });
    expect(visibleWithoutOrg).toEqual([]);
  });

  it("populates Casa Marea Demo finance, SAT CoA, self-invoice & HR schedules idempotently", async () => {
    const first = await seedDemoData(testPrisma);
    const second = await seedDemoData(testPrisma);

    expect(second.fiscalConfigId).toBe(first.fiscalConfigId);
    expect(second.ledgerAccountIds).toEqual(first.ledgerAccountIds);
    expect(second.journalIds).toEqual(first.journalIds);
    expect(second.accountMoveIds).toEqual(first.accountMoveIds);
    expect(second.expenseClaimIds).toEqual(first.expenseClaimIds);
    expect(second.selfInvoiceTokenIds).toEqual(first.selfInvoiceTokenIds);
    expect(second.shiftScheduleIds).toEqual(first.shiftScheduleIds);
    expect(second.attendanceRecordIds).toEqual(first.attendanceRecordIds);

    const org = await testPrisma.organization.findUniqueOrThrow({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      include: {
        fiscalConfig: true,
        ledgerAccounts: true,
        journals: true,
        accountMoves: { include: { lines: true } },
        expenseClaims: true,
        selfInvoiceTokens: true,
        shiftSchedules: true,
        attendanceRecords: true,
      },
    });

    expect(org.fiscalConfig).toMatchObject({
      rfc: "CMA240101AB1",
      pacProvider: PacProvider.SANDBOX,
      pacSandboxMode: true,
      regimenFiscal: "601",
      expeditionZip: "06700",
    });

    expect(org.ledgerAccounts).toHaveLength(18);
    expect(org.journals.map((j) => j.code).sort()).toEqual(["BANC", "CAJA", "COMP", "VENT"]);

    expect(org.expenseClaims).toHaveLength(2);
    expect(org.accountMoves).toHaveLength(3);
    for (const move of org.accountMoves) {
      const sumDebit = move.lines.reduce((acc, l) => acc + l.debitCents, 0);
      const sumCredit = move.lines.reduce((acc, l) => acc + l.creditCents, 0);
      expect(sumDebit).toBe(sumCredit);
      expect(sumDebit).toBeGreaterThan(0);
    }

    expect(org.selfInvoiceTokens).toHaveLength(1);
    expect(org.selfInvoiceTokens[0]).toMatchObject({
      ticketCode: "CM001",
      totalCents: 69000,
    });

    expect(org.shiftSchedules.map((s) => s.name).sort()).toEqual(["Matutino", "Vespertino"]);
    expect(org.attendanceRecords).toHaveLength(3);
  });
});
