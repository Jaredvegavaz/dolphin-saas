import {
  EmployeePosRole,
  KdsEventType,
  KdsStatus,
  KitchenMessageStatus,
  PosOrderState,
  TaxZone,
  type PrismaClient,
} from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createId,
  createPrismaClient,
  getTenantDb,
  TenantIsolationError,
  withTenantTransaction,
} from "../index";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";

interface KdsTenantFixtures {
  orgId: string;
  locId: string;
  userId: string;
  employeeId: string;
  menuItemId: string;
  orderId: string;
  orderLineId: string;
  kdsEventId: string;
  kitchenMessageId: string;
  realtimeEventId: string;
}

async function createKdsFixtures(
  client: PrismaClient,
  tag: string,
): Promise<KdsTenantFixtures> {
  const org = await client.organization.create({
    data: { name: `KDS Org ${tag}`, slug: `kds-org-${tag}` },
  });
  const loc = await client.location.create({
    data: {
      organizationId: org.id,
      name: `Cocina ${tag}`,
      slug: `cocina-${tag}`,
      taxZone: TaxZone.GENERAL_16,
    },
  });
  const user = await client.user.create({
    data: { name: `Chef ${tag}`, email: `kds-user-${tag}@test.local` },
  });
  const employee = await client.employee.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      userId: user.id,
      fullName: `Mesero ${tag}`,
      badgeCode: `W-${tag}`,
      posRole: EmployeePosRole.KITCHEN,
    },
  });
  const menuItem = await client.menuItem.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      name: `Aguachile ${tag}`,
      sku: `KDS-SKU-${tag}`,
      basePriceCents: 18500,
    },
  });
  const order = await client.posOrder.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      uuid: `kds-ord-${tag}`,
      orderNumber: `KDS-${tag}`,
      dailyFolio: 1,
      ticketCode: `K${tag.slice(0, 4)}`,
      state: PosOrderState.DRAFT,
      kdsStatus: KdsStatus.IN_PREP,
      claimedByEmployeeId: employee.id,
      claimedAt: new Date(),
      prepStartedAt: new Date(),
    },
  });
  const orderLine = await client.posOrderLine.create({
    data: {
      organizationId: org.id,
      orderId: order.id,
      uuid: `kds-line-${tag}`,
      menuItemId: menuItem.id,
      productNameSnapshot: menuItem.name,
      qty: "1.0000",
      unitPriceCents: 18500,
      subtotalExclCents: 15948,
      taxCents: 2552,
      subtotalInclCents: 18500,
      taxSnapshotJson: [{ name: "IVA 16%", rateBps: 1600, amountCents: 2552 }],
    },
  });
  const kdsEvent = await client.orderKdsEvent.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      orderId: order.id,
      orderLineId: orderLine.id,
      eventType: KdsEventType.STARTED_PREP,
      actorEmployeeId: employee.id,
      actorUserId: user.id,
      stationName: "Barra Fría",
      payloadJson: { station: "Barra Fría" },
    },
  });
  const kitchenMessage = await client.kitchenMessage.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      orderId: order.id,
      tableName: "Mesa 4",
      message: `Sin cilantro ${tag}`,
      status: KitchenMessageStatus.ACTIVE,
      sentByEmployeeId: employee.id,
      sentByName: employee.fullName,
    },
  });
  const realtimeEvent = await client.realtimeEvent.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      channel: "kds",
      eventType: "kds.started_prep",
      entityId: order.id,
      payloadJson: { orderId: order.id, tag },
    },
  });

  return {
    orgId: org.id,
    locId: loc.id,
    userId: user.id,
    employeeId: employee.id,
    menuItemId: menuItem.id,
    orderId: order.id,
    orderLineId: orderLine.id,
    kdsEventId: kdsEvent.id,
    kitchenMessageId: kitchenMessage.id,
    realtimeEventId: realtimeEvent.id,
  };
}

describe("KDS & realtime models tenant isolation (getTenantDb + Postgres RLS)", () => {
  let testPrisma: PrismaClient;
  const suffixA = createId().slice(0, 8);
  const suffixB = createId().slice(0, 8);
  let tenantA: KdsTenantFixtures;
  let tenantB: KdsTenantFixtures;

  beforeAll(async () => {
    testPrisma = createPrismaClient(TEST_DB_URL);
    tenantA = await createKdsFixtures(testPrisma, `a-${suffixA}`);
    tenantB = await createKdsFixtures(testPrisma, `b-${suffixB}`);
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

  it("isolates OrderKdsEvent, KitchenMessage, and RealtimeEvent reads and writes via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: tenantA.orgId }, testPrisma);

    expect((await dbA.orderKdsEvent.findMany()).map((r) => r.id)).toEqual([
      tenantA.kdsEventId,
    ]);
    expect((await dbA.kitchenMessage.findMany()).map((r) => r.id)).toEqual([
      tenantA.kitchenMessageId,
    ]);
    expect((await dbA.realtimeEvent.findMany()).map((r) => r.id)).toEqual([
      tenantA.realtimeEventId,
    ]);

    expect(
      await dbA.orderKdsEvent.findUnique({ where: { id: tenantB.kdsEventId } }),
    ).toBeNull();
    expect(
      await dbA.kitchenMessage.findUnique({
        where: { id: tenantB.kitchenMessageId },
      }),
    ).toBeNull();
    expect(
      await dbA.realtimeEvent.findUnique({
        where: { id: tenantB.realtimeEventId },
      }),
    ).toBeNull();

    await expect(
      dbA.orderKdsEvent.findUniqueOrThrow({ where: { id: tenantB.kdsEventId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.kitchenMessage.update({
        where: { id: tenantB.kitchenMessageId },
        data: { status: KitchenMessageStatus.DISMISSED },
      }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.orderKdsEvent.delete({ where: { id: tenantB.kdsEventId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.realtimeEvent.delete({ where: { id: tenantB.realtimeEventId } }),
    ).rejects.toThrow(TenantIsolationError);

    // Cross-tenant locationId and organizationId creation are blocked
    await expect(
      dbA.orderKdsEvent.create({
        data: {
          organizationId: tenantA.orgId,
          locationId: tenantB.locId,
          orderId: tenantA.orderId,
          eventType: KdsEventType.PING_WAITER,
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.kitchenMessage.create({
        data: {
          organizationId: tenantB.orgId,
          locationId: tenantA.locId,
          message: "Spoof",
          sentByName: "Spoof",
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.realtimeEvent.create({
        data: {
          organizationId: tenantA.orgId,
          locationId: tenantB.locId,
          channel: "waiter",
          eventType: "waiter.ping",
          payloadJson: { spoof: true },
        },
      }),
    ).rejects.toThrow(TenantIsolationError);
  });

  it("allows intra-tenant KDS lifecycle mutations and outbox events via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: tenantA.orgId }, testPrisma);
    const now = new Date();

    const updatedOrder = await dbA.posOrder.update({
      where: { id: tenantA.orderId },
      data: {
        kdsStatus: KdsStatus.READY,
        readyAt: now,
      },
      include: { kdsEvents: true },
    });
    expect(updatedOrder.readyAt).toEqual(now);
    expect(updatedOrder.claimedByEmployeeId).toBe(tenantA.employeeId);
    expect(updatedOrder.kdsEvents).toHaveLength(1);

    const readyEvent = await dbA.orderKdsEvent.create({
      data: {
        organizationId: tenantA.orgId,
        locationId: tenantA.locId,
        orderId: tenantA.orderId,
        eventType: KdsEventType.BUMPED_READY,
        actorEmployeeId: tenantA.employeeId,
      },
    });
    expect(readyEvent.eventType).toBe(KdsEventType.BUMPED_READY);

    const dismissed = await dbA.kitchenMessage.update({
      where: { id: tenantA.kitchenMessageId },
      data: {
        status: KitchenMessageStatus.DISMISSED,
        dismissedByEmployeeId: tenantA.employeeId,
        dismissedAt: now,
      },
    });
    expect(dismissed.status).toBe(KitchenMessageStatus.DISMISSED);

    const outbox = await dbA.realtimeEvent.create({
      data: {
        organizationId: tenantA.orgId,
        locationId: tenantA.locId,
        channel: "waiter",
        eventType: "order.ready",
        entityId: tenantA.orderId,
        payloadJson: { orderId: tenantA.orderId },
      },
    });
    expect(outbox.channel).toBe("waiter");
  });

  it("enforces raw SQL PostgreSQL RLS on OrderKdsEvent, KitchenMessage, and RealtimeEvent", async () => {
    await withTenantTransaction(
      { organizationId: tenantA.orgId, locationId: tenantA.locId },
      async (tx) => {
        const tables = [
          "OrderKdsEvent",
          "KitchenMessage",
          "RealtimeEvent",
        ] as const;
        const expectedA: Record<(typeof tables)[number], string> = {
          OrderKdsEvent: tenantA.kdsEventId,
          KitchenMessage: tenantA.kitchenMessageId,
          RealtimeEvent: tenantA.realtimeEventId,
        };
        const forbiddenB: Record<(typeof tables)[number], string> = {
          OrderKdsEvent: tenantB.kdsEventId,
          KitchenMessage: tenantB.kitchenMessageId,
          RealtimeEvent: tenantB.realtimeEventId,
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
          await tx.$executeRaw`UPDATE "OrderKdsEvent" SET "stationName" = 'RLS' WHERE "id" = ${tenantB.kdsEventId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "KitchenMessage" SET "status" = 'DISMISSED' WHERE "id" = ${tenantB.kitchenMessageId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "RealtimeEvent" WHERE "id" = ${tenantB.realtimeEventId}`,
        ).toBe(0);
      },
      testPrisma,
    );

    // Raw SQL INSERT into Tenant B fails WITH CHECK RLS policy on all 3 tables
    await expect(
      withTenantTransaction(
        { organizationId: tenantA.orgId },
        async (tx) => {
          await tx.$executeRaw`
            INSERT INTO "OrderKdsEvent" ("id", "organizationId", "locationId", "orderId", "eventType", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, ${tenantB.locId}, ${tenantB.orderId}, 'PING_WAITER', NOW())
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
            INSERT INTO "KitchenMessage" ("id", "organizationId", "locationId", "message", "sentByName", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, ${tenantB.locId}, 'Spoof', 'Spoof', NOW())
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
            INSERT INTO "RealtimeEvent" ("id", "organizationId", "locationId", "channel", "eventType", "payloadJson", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, ${tenantB.locId}, 'kds', 'spoof', '{}'::jsonb, NOW())
          `;
        },
        testPrisma,
      ),
    ).rejects.toThrow(/row-level security/i);

    // Fail-closed when app.current_organization_id is unset under dolphin_app
    const visibleWithoutOrg = await testPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE dolphin_app`;
      return tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "RealtimeEvent"
      `;
    });
    expect(visibleWithoutOrg).toEqual([]);
  });
});
