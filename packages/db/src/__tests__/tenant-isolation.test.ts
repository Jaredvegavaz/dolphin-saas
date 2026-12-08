import { EmployeePosRole, TaxZone, type PrismaClient } from "@prisma/client";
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

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";

describe("multi-tenant isolation (Prisma extension + Postgres RLS)", () => {
  let testPrisma: PrismaClient;
  const runSuffix = createId().slice(0, 8);

  let orgAId = "";
  let orgBId = "";
  let locAId = "";
  let locBId = "";
  let empAId = "";
  let empBId = "";

  beforeAll(async () => {
    testPrisma = createPrismaClient(TEST_DB_URL);

    const orgA = await testPrisma.organization.create({
      data: {
        name: `Tenant A ${runSuffix}`,
        slug: `tenant-a-${runSuffix}`,
      },
    });
    const orgB = await testPrisma.organization.create({
      data: {
        name: `Tenant B ${runSuffix}`,
        slug: `tenant-b-${runSuffix}`,
      },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    const locA = await testPrisma.location.create({
      data: {
        organizationId: orgAId,
        name: "Sucursal A",
        slug: "sucursal-a",
        taxZone: TaxZone.GENERAL_16,
      },
    });
    const locB = await testPrisma.location.create({
      data: {
        organizationId: orgBId,
        name: "Sucursal B",
        slug: "sucursal-b",
        taxZone: TaxZone.BORDER_8,
      },
    });
    locAId = locA.id;
    locBId = locB.id;

    const empA = await testPrisma.employee.create({
      data: {
        organizationId: orgAId,
        locationId: locAId,
        fullName: "Empleado A",
        badgeCode: `A-${runSuffix}`,
        posRole: EmployeePosRole.CASHIER,
        hourlyRateCents: 12000,
      },
    });
    const empB = await testPrisma.employee.create({
      data: {
        organizationId: orgBId,
        locationId: locBId,
        fullName: "Empleado B",
        badgeCode: `B-${runSuffix}`,
        posRole: EmployeePosRole.MANAGER,
        hourlyRateCents: 18000,
      },
    });
    empAId = empA.id;
    empBId = empB.id;
  });

  afterAll(async () => {
    if (orgAId || orgBId) {
      await testPrisma.organization.deleteMany({
        where: { id: { in: [orgAId, orgBId].filter(Boolean) } },
      });
    }
    await testPrisma.$disconnect();
  });

  it("blocks Tenant A from reading Tenant B Location and Employee records via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: orgAId }, testPrisma);

    const locations = await dbA.location.findMany();
    expect(locations.map((l) => l.id)).toEqual([locAId]);

    const employees = await dbA.employee.findMany();
    expect(employees.map((e) => e.id)).toEqual([empAId]);

    const spoofedLocs = await dbA.location.findMany({
      where: { organizationId: orgBId },
    });
    expect(spoofedLocs).toEqual([]);

    expect(
      await dbA.location.findUnique({ where: { id: locBId } }),
    ).toBeNull();
    expect(
      await dbA.employee.findUnique({ where: { id: empBId } }),
    ).toBeNull();

    await expect(
      dbA.location.findUniqueOrThrow({ where: { id: locBId } }),
    ).rejects.toThrow(TenantIsolationError);

    const ownProjected = await dbA.location.findUnique({
      where: { id: locAId },
      select: { id: true, name: true },
    });
    expect(ownProjected).toEqual({ id: locAId, name: "Sucursal A" });
  });

  it("blocks Tenant A from creating, updating, or deleting Tenant B records via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: orgAId }, testPrisma);

    await expect(
      dbA.location.create({
        data: {
          organizationId: orgBId,
          name: "Spoofed Loc",
          slug: "spoofed-loc",
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.employee.create({
        data: {
          organizationId: orgAId,
          locationId: locBId,
          fullName: "Cross-Branch Intruder",
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.location.update({
        where: { id: locBId },
        data: { name: "Hacked B" },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.employee.update({
        where: { id: empBId },
        data: { fullName: "Hacked Emp B" },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.location.update({
        where: { id: locAId },
        data: { organizationId: orgBId },
      }),
    ).rejects.toThrow(TenantIsolationError);

    const updateManyLoc = await dbA.location.updateMany({
      where: { id: locBId },
      data: { name: "Hacked B" },
    });
    expect(updateManyLoc.count).toBe(0);

    const updateManyEmp = await dbA.employee.updateMany({
      where: { id: empBId },
      data: { fullName: "Hacked Emp B" },
    });
    expect(updateManyEmp.count).toBe(0);

    await expect(
      dbA.location.delete({ where: { id: locBId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.employee.delete({ where: { id: empBId } }),
    ).rejects.toThrow(TenantIsolationError);

    const deleteManyLoc = await dbA.location.deleteMany({
      where: { id: locBId },
    });
    expect(deleteManyLoc.count).toBe(0);

    const deleteManyEmp = await dbA.employee.deleteMany({
      where: { id: empBId },
    });
    expect(deleteManyEmp.count).toBe(0);

    await expect(
      dbA.location.upsert({
        where: { id: locBId },
        create: {
          organizationId: orgAId,
          name: "Upsert Spoof",
          slug: "upsert-spoof",
        },
        update: { name: "Hacked Upsert" },
      }),
    ).rejects.toThrow(TenantIsolationError);

    const locBAfter = await testPrisma.location.findUniqueOrThrow({
      where: { id: locBId },
    });
    const empBAfter = await testPrisma.employee.findUniqueOrThrow({
      where: { id: empBId },
    });
    expect(locBAfter.name).toBe("Sucursal B");
    expect(empBAfter.fullName).toBe("Empleado B");
  });

  it("enforces raw SQL PostgreSQL RLS via dolphin_app role inside withTenantTransaction", async () => {
    await withTenantTransaction(
      { organizationId: orgAId, locationId: locAId },
      async (tx) => {
        const roleRows = await tx.$queryRaw<Array<{ current_user: string }>>`
          SELECT current_user::text AS current_user
        `;
        expect(roleRows[0]?.current_user).toBe("dolphin_app");

        const visibleLocations = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "Location"
        `;
        expect(visibleLocations.map((r) => r.id)).toContain(locAId);
        expect(visibleLocations.map((r) => r.id)).not.toContain(locBId);

        const visibleEmployees = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "Employee"
        `;
        expect(visibleEmployees.map((r) => r.id)).toContain(empAId);
        expect(visibleEmployees.map((r) => r.id)).not.toContain(empBId);

        const updatedLocCount = await tx.$executeRaw`
          UPDATE "Location" SET "name" = 'RLS Hacked' WHERE "id" = ${locBId}
        `;
        expect(updatedLocCount).toBe(0);

        const updatedEmpCount = await tx.$executeRaw`
          UPDATE "Employee" SET "fullName" = 'RLS Hacked' WHERE "id" = ${empBId}
        `;
        expect(updatedEmpCount).toBe(0);

        const deletedLocCount = await tx.$executeRaw`
          DELETE FROM "Location" WHERE "id" = ${locBId}
        `;
        expect(deletedLocCount).toBe(0);

        const deletedEmpCount = await tx.$executeRaw`
          DELETE FROM "Employee" WHERE "id" = ${empBId}
        `;
        expect(deletedEmpCount).toBe(0);
      },
      testPrisma,
    );

    // Raw SQL INSERT into Tenant B fails RLS WITH CHECK when scoped as Tenant A
    await expect(
      withTenantTransaction(
        { organizationId: orgAId },
        async (tx) => {
          const fakeId = createId();
          await tx.$executeRaw`
            INSERT INTO "Location" ("id", "organizationId", "name", "slug", "updatedAt")
            VALUES (${fakeId}, ${orgBId}, 'RLS Insert Spoof', 'rls-spoof', NOW())
          `;
        },
        testPrisma,
      ),
    ).rejects.toThrow(/row-level security/i);

    // Unset app.current_organization_id hides all tenant rows under dolphin_app
    const unscopedVisibleCount = await testPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE dolphin_app`;
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Location"
      `;
      return rows.length;
    });
    expect(unscopedVisibleCount).toBe(0);

    const locBAfter = await testPrisma.location.findUniqueOrThrow({
      where: { id: locBId },
    });
    const empBAfter = await testPrisma.employee.findUniqueOrThrow({
      where: { id: empBId },
    });
    expect(locBAfter.name).toBe("Sucursal B");
    expect(empBAfter.fullName).toBe("Empleado B");
  });

  it("runs seedDemoData idempotently on dolphin_test", async () => {
    const first = await seedDemoData(testPrisma);
    const second = await seedDemoData(testPrisma);

    expect(second.organizationId).toBe(first.organizationId);
    expect(second.locationIds).toEqual(first.locationIds);

    const org = await testPrisma.organization.findUniqueOrThrow({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      include: { locations: true, employees: true, members: true },
    });
    expect(org.name).toBe("Casa Marea Demo");
    expect(org.locations).toHaveLength(2);
    expect(org.members).toHaveLength(6);
    expect(org.employees).toHaveLength(7);

    const auditCount = await testPrisma.auditLog.count({
      where: { organizationId: org.id, action: "seed.initialized" },
    });
    expect(auditCount).toBe(1);
  });
});
