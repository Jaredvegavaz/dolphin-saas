import {
  PosOrderState,
  PosSessionState,
  PrintJobStatus,
  PrintJobType,
  TaxZone,
  type PrismaClient,
} from "@prisma/client";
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

interface TenantPosFixtures {
  orgId: string;
  locId: string;
  userId: string;
  menuItemId: string;
  tableId: string;
  terminalId: string;
  sessionId: string;
  orderId: string;
  printJobId: string;
}

async function createTenantPosFixtures(
  client: PrismaClient,
  tag: string,
): Promise<TenantPosFixtures> {
  const org = await client.organization.create({
    data: { name: `POS Org ${tag}`, slug: `pos-org-${tag}` },
  });
  const loc = await client.location.create({
    data: {
      organizationId: org.id,
      name: `Sucursal ${tag}`,
      slug: `sucursal-${tag}`,
      taxZone: TaxZone.GENERAL_16,
    },
  });
  const user = await client.user.create({
    data: { name: `User ${tag}`, email: `pos-user-${tag}@test.local` },
  });
  const menuItem = await client.menuItem.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      name: `Taco ${tag}`,
      sku: `SKU-${tag}`,
      basePriceCents: 12000,
    },
  });
  const floor = await client.restaurantFloor.create({
    data: { organizationId: org.id, locationId: loc.id, name: `Piso ${tag}` },
  });
  const table = await client.restaurantTable.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      floorId: floor.id,
      name: `Mesa ${tag}`,
      tableNumber: 1,
      qrIdentifier: `qr-${tag}`,
    },
  });
  const terminal = await client.posTerminalConfig.create({
    data: { organizationId: org.id, locationId: loc.id, name: `Caja ${tag}` },
  });
  const session = await client.posSession.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      terminalConfigId: terminal.id,
      code: `SES-${tag}`,
      openedByUserId: user.id,
      state: PosSessionState.OPENED,
    },
  });
  const order = await client.posOrder.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      uuid: `ord-${tag}`,
      sessionId: session.id,
      terminalConfigId: terminal.id,
      tableId: table.id,
      orderNumber: `ORD-${tag}`,
      dailyFolio: 1,
      ticketCode: `T${tag.slice(0, 4)}`,
      state: PosOrderState.DRAFT,
    },
  });
  const printJob = await client.printJob.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      orderId: order.id,
      jobType: PrintJobType.KITCHEN_DELTA,
      status: PrintJobStatus.PENDING,
      payloadText: `Ticket ${tag}`,
    },
  });

  return {
    orgId: org.id,
    locId: loc.id,
    userId: user.id,
    menuItemId: menuItem.id,
    tableId: table.id,
    terminalId: terminal.id,
    sessionId: session.id,
    orderId: order.id,
    printJobId: printJob.id,
  };
}

describe("POS models tenant isolation (getTenantDb + Postgres RLS)", () => {
  let testPrisma: PrismaClient;
  const suffixA = createId().slice(0, 8);
  const suffixB = createId().slice(0, 8);
  let tenantA: TenantPosFixtures;
  let tenantB: TenantPosFixtures;

  beforeAll(async () => {
    testPrisma = createPrismaClient(TEST_DB_URL);
    tenantA = await createTenantPosFixtures(testPrisma, `a-${suffixA}`);
    tenantB = await createTenantPosFixtures(testPrisma, `b-${suffixB}`);
  });

  afterAll(async () => {
    const orgIds = [tenantA?.orgId, tenantB?.orgId].filter(Boolean);
    const userIds = [tenantA?.userId, tenantB?.userId].filter(Boolean);
    if (orgIds.length > 0) {
      await testPrisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    }
    if (userIds.length > 0) {
      await testPrisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await testPrisma.$disconnect();
  });

  it("isolates MenuItem, RestaurantTable, PosSession, PosOrder, and PrintJob via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: tenantA.orgId }, testPrisma);

    expect((await dbA.menuItem.findMany()).map((r) => r.id)).toEqual([tenantA.menuItemId]);
    expect((await dbA.restaurantTable.findMany()).map((r) => r.id)).toEqual([tenantA.tableId]);
    expect((await dbA.posSession.findMany()).map((r) => r.id)).toEqual([tenantA.sessionId]);
    expect((await dbA.posOrder.findMany()).map((r) => r.id)).toEqual([tenantA.orderId]);
    expect((await dbA.printJob.findMany()).map((r) => r.id)).toEqual([tenantA.printJobId]);

    expect(await dbA.menuItem.findUnique({ where: { id: tenantB.menuItemId } })).toBeNull();
    expect(await dbA.restaurantTable.findUnique({ where: { id: tenantB.tableId } })).toBeNull();
    expect(await dbA.posSession.findUnique({ where: { id: tenantB.sessionId } })).toBeNull();
    expect(await dbA.posOrder.findUnique({ where: { id: tenantB.orderId } })).toBeNull();
    expect(await dbA.printJob.findUnique({ where: { id: tenantB.printJobId } })).toBeNull();

    await expect(
      dbA.menuItem.update({ where: { id: tenantB.menuItemId }, data: { name: "Hacked" } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.restaurantTable.delete({ where: { id: tenantB.tableId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.posSession.update({ where: { id: tenantB.sessionId }, data: { openingNotes: "Hacked" } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.posOrder.update({ where: { id: tenantB.orderId }, data: { kitchenNote: "Hacked" } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.printJob.delete({ where: { id: tenantB.printJobId } }),
    ).rejects.toThrow(TenantIsolationError);

    // Cross-branch locationId injection is blocked by getTenantDb
    await expect(
      dbA.posOrder.create({
        data: {
          organizationId: tenantA.orgId,
          locationId: tenantB.locId,
          uuid: `spoof-${createId()}`,
          orderNumber: `SPOOF-${createId()}`,
          dailyFolio: 99,
          ticketCode: "SPOOF",
        },
      }),
    ).rejects.toThrow(TenantIsolationError);
  });

  it("enforces raw SQL PostgreSQL RLS on MenuItem, RestaurantTable, PosOrder, PosSession, and PrintJob", async () => {
    await withTenantTransaction(
      { organizationId: tenantA.orgId, locationId: tenantA.locId },
      async (tx) => {
        const tables = ["MenuItem", "RestaurantTable", "PosOrder", "PosSession", "PrintJob"] as const;
        const expectedA: Record<(typeof tables)[number], string> = {
          MenuItem: tenantA.menuItemId,
          RestaurantTable: tenantA.tableId,
          PosOrder: tenantA.orderId,
          PosSession: tenantA.sessionId,
          PrintJob: tenantA.printJobId,
        };
        const forbiddenB: Record<(typeof tables)[number], string> = {
          MenuItem: tenantB.menuItemId,
          RestaurantTable: tenantB.tableId,
          PosOrder: tenantB.orderId,
          PosSession: tenantB.sessionId,
          PrintJob: tenantB.printJobId,
        };

        for (const table of tables) {
          const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            `SELECT id FROM "${table}"`,
          );
          const ids = rows.map((r) => r.id);
          expect(ids).toContain(expectedA[table]);
          expect(ids).not.toContain(forbiddenB[table]);
        }

        expect(
          await tx.$executeRaw`UPDATE "MenuItem" SET "name" = 'RLS' WHERE "id" = ${tenantB.menuItemId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "RestaurantTable" SET "name" = 'RLS' WHERE "id" = ${tenantB.tableId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "PosOrder" SET "kitchenNote" = 'RLS' WHERE "id" = ${tenantB.orderId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "PosSession" SET "openingNotes" = 'RLS' WHERE "id" = ${tenantB.sessionId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "PrintJob" WHERE "id" = ${tenantB.printJobId}`,
        ).toBe(0);
      },
      testPrisma,
    );

    // Raw SQL INSERT into Tenant B fails WITH CHECK policy
    await expect(
      withTenantTransaction(
        { organizationId: tenantA.orgId },
        async (tx) => {
          await tx.$executeRaw`
            INSERT INTO "PrintJob" ("id", "organizationId", "locationId", "jobType", "payloadText", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, ${tenantB.locId}, 'KITCHEN_DELTA', 'Spoof', NOW())
          `;
        },
        testPrisma,
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it("populates full Casa Marea Demo POS & catalog dataset idempotently", async () => {
    const first = await seedDemoData(testPrisma);
    const second = await seedDemoData(testPrisma);
    expect(second.orderIds).toEqual(first.orderIds);

    const org = await testPrisma.organization.findUniqueOrThrow({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      include: {
        taxes: true,
        fiscalPositions: true,
        menuCategories: true,
        menuItems: true,
        restaurantFloors: true,
        restaurantTables: true,
        courseTemplates: true,
        posTerminalConfigs: true,
        paymentMethodConfigs: true,
        kitchenPrinters: true,
        posSessions: true,
        posOrders: true,
      },
    });

    expect(org.taxes).toHaveLength(4);
    expect(org.fiscalPositions.map((f) => f.name)).toContain("Frontera 8%");
    expect(org.menuCategories).toHaveLength(5);
    expect(org.menuItems).toHaveLength(12);
    expect(org.restaurantFloors).toHaveLength(2);
    expect(org.restaurantTables).toHaveLength(10);
    expect(org.courseTemplates).toHaveLength(3);
    expect(org.posTerminalConfigs).toHaveLength(2);
    expect(org.paymentMethodConfigs).toHaveLength(8);
    expect(org.kitchenPrinters).toHaveLength(3);
    expect(org.posSessions).toHaveLength(1);
    expect(org.posSessions[0]?.state).toBe(PosSessionState.OPENED);
    expect(org.posOrders).toHaveLength(2);
  });
});
