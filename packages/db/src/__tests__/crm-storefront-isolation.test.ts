import {
  CouponDiscountType,
  CustomerVisitSource,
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
import {
  createCrmStorefrontFixtures,
  type CrmStorefrontFixtures,
} from "./helpers/crm-storefront-fixtures";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";

const CRM_STOREFRONT_TABLES = [
  "Customer",
  "CustomerVisit",
  "LoyaltyProgram",
  "LoyaltyCoupon",
  "LoyaltyLedgerEntry",
  "StorefrontConfig",
  "DeliveryZone",
  "PublicOrderTrackingToken",
] as const;

type CrmStorefrontTable = (typeof CRM_STOREFRONT_TABLES)[number];

function tableIdMap(
  f: CrmStorefrontFixtures,
): Record<CrmStorefrontTable, string> {
  return {
    Customer: f.customerId,
    CustomerVisit: f.customerVisitId,
    LoyaltyProgram: f.loyaltyProgramId,
    LoyaltyCoupon: f.loyaltyCouponId,
    LoyaltyLedgerEntry: f.loyaltyLedgerEntryId,
    StorefrontConfig: f.storefrontConfigId,
    DeliveryZone: f.deliveryZoneId,
    PublicOrderTrackingToken: f.publicOrderTrackingTokenId,
  };
}

describe("CRM, loyalty, coupons, storefront, delivery zones & tracking isolation", () => {
  let testPrisma: PrismaClient;
  const suffixA = createId().slice(0, 8);
  const suffixB = createId().slice(0, 8);
  let tenantA: CrmStorefrontFixtures;
  let tenantB: CrmStorefrontFixtures;

  beforeAll(async () => {
    testPrisma = createPrismaClient(TEST_DB_URL);
    tenantA = await createCrmStorefrontFixtures(testPrisma, `a-${suffixA}`);
    tenantB = await createCrmStorefrontFixtures(testPrisma, `b-${suffixB}`);
  });

  afterAll(async () => {
    const orgIds = [tenantA?.orgId, tenantB?.orgId].filter(Boolean);
    if (orgIds.length > 0) {
      await testPrisma.organization.deleteMany({
        where: { id: { in: orgIds } },
      });
    }
    await testPrisma.$disconnect();
  });

  it("isolates all 8 CRM, loyalty & storefront models via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: tenantA.orgId }, testPrisma);

    expect((await dbA.customer.findMany()).map((r) => r.id)).toEqual([
      tenantA.customerId,
    ]);
    expect((await dbA.customerVisit.findMany()).map((r) => r.id)).toEqual([
      tenantA.customerVisitId,
    ]);
    expect((await dbA.loyaltyProgram.findMany()).map((r) => r.id)).toEqual([
      tenantA.loyaltyProgramId,
    ]);
    expect((await dbA.loyaltyCoupon.findMany()).map((r) => r.id)).toEqual([
      tenantA.loyaltyCouponId,
    ]);
    expect((await dbA.loyaltyLedgerEntry.findMany()).map((r) => r.id)).toEqual([
      tenantA.loyaltyLedgerEntryId,
    ]);
    expect((await dbA.storefrontConfig.findMany()).map((r) => r.id)).toEqual([
      tenantA.storefrontConfigId,
    ]);
    expect((await dbA.deliveryZone.findMany()).map((r) => r.id)).toEqual([
      tenantA.deliveryZoneId,
    ]);
    expect(
      (await dbA.publicOrderTrackingToken.findMany()).map((r) => r.id),
    ).toEqual([tenantA.publicOrderTrackingTokenId]);

    expect(
      await dbA.customer.findUnique({ where: { id: tenantB.customerId } }),
    ).toBeNull();
    expect(
      await dbA.loyaltyCoupon.findUnique({
        where: { id: tenantB.loyaltyCouponId },
      }),
    ).toBeNull();
    expect(
      await dbA.storefrontConfig.findUnique({
        where: { id: tenantB.storefrontConfigId },
      }),
    ).toBeNull();
    expect(
      await dbA.publicOrderTrackingToken.findUnique({
        where: { id: tenantB.publicOrderTrackingTokenId },
      }),
    ).toBeNull();

    await expect(
      dbA.customer.findUniqueOrThrow({ where: { id: tenantB.customerId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.customer.update({
        where: { id: tenantB.customerId },
        data: { fullName: "Hacked" },
      }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.loyaltyCoupon.update({
        where: { id: tenantB.loyaltyCouponId },
        data: { isActive: false },
      }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.deliveryZone.delete({ where: { id: tenantB.deliveryZoneId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.publicOrderTrackingToken.delete({
        where: { id: tenantB.publicOrderTrackingTokenId },
      }),
    ).rejects.toThrow(TenantIsolationError);

    // Cross-tenant orgId and cross-branch locationId injection are blocked
    await expect(
      dbA.loyaltyProgram.create({
        data: {
          organizationId: tenantB.orgId,
          name: `Spoof ${createId()}`,
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.deliveryZone.create({
        data: {
          organizationId: tenantA.orgId,
          locationId: tenantB.locId,
          name: `Spoof Zone ${createId()}`,
          postalCodes: ["06700"],
          feeCents: 3500,
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.customerVisit.create({
        data: {
          organizationId: tenantA.orgId,
          locationId: tenantB.locId,
          customerId: tenantA.customerId,
          source: CustomerVisitSource.POS_DINE_IN,
          spentCents: 10000,
        },
      }),
    ).rejects.toThrow(TenantIsolationError);
  });

  it("enforces raw SQL PostgreSQL RLS across all 8 CRM & storefront tables", async () => {
    const expectedA = tableIdMap(tenantA);
    const forbiddenB = tableIdMap(tenantB);

    await withTenantTransaction(
      { organizationId: tenantA.orgId, locationId: tenantA.locId },
      async (tx) => {
        for (const table of CRM_STOREFRONT_TABLES) {
          const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            `SELECT id FROM "${table}"`,
          );
          const ids = rows.map((r) => r.id);
          expect(ids).toContain(expectedA[table]);
          expect(ids).not.toContain(forbiddenB[table]);
        }

        expect(
          await tx.$executeRaw`UPDATE "Customer" SET "fullName" = 'RLS' WHERE "id" = ${tenantB.customerId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "LoyaltyCoupon" SET "isActive" = false WHERE "id" = ${tenantB.loyaltyCouponId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "StorefrontConfig" SET "isPublished" = false WHERE "id" = ${tenantB.storefrontConfigId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "DeliveryZone" WHERE "id" = ${tenantB.deliveryZoneId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "PublicOrderTrackingToken" WHERE "id" = ${tenantB.publicOrderTrackingTokenId}`,
        ).toBe(0);
      },
      testPrisma,
    );

    // Raw SQL INSERT into Tenant B fails WITH CHECK RLS policy
    await expect(
      withTenantTransaction(
        { organizationId: tenantA.orgId },
        async (tx) => {
          await tx.$executeRaw`
            INSERT INTO "Customer" ("id", "organizationId", "fullName", "tags", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, 'Spoof Customer', ARRAY[]::text[], NOW())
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
            INSERT INTO "DeliveryZone" ("id", "organizationId", "locationId", "name", "postalCodes", "feeCents", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, ${tenantB.locId}, 'Spoof Zone', ARRAY['06700']::text[], 3500, NOW())
          `;
        },
        testPrisma,
      ),
    ).rejects.toThrow(/row-level security/i);

    // Fail-closed when app.current_organization_id is unset under dolphin_app
    const visibleWithoutOrg = await testPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE dolphin_app`;
      const customers = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Customer"
      `;
      const configs = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "StorefrontConfig"
      `;
      const tokens = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "PublicOrderTrackingToken"
      `;
      return [...customers, ...configs, ...tokens];
    });
    expect(visibleWithoutOrg).toEqual([]);
  });

  it("populates Casa Marea Demo CRM, loyalty, coupons, storefront & delivery zones idempotently", async () => {
    const first = await seedDemoData(testPrisma);
    const second = await seedDemoData(testPrisma);

    expect(second.storefrontConfigIds).toEqual(first.storefrontConfigIds);
    expect(second.deliveryZoneIds).toEqual(first.deliveryZoneIds);
    expect(second.loyaltyProgramIds).toEqual(first.loyaltyProgramIds);
    expect(second.loyaltyCouponIds).toEqual(first.loyaltyCouponIds);
    expect(second.customerIds).toEqual(first.customerIds);

    const org = await testPrisma.organization.findUniqueOrThrow({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      include: {
        storefrontConfigs: true,
        deliveryZones: true,
        loyaltyPrograms: true,
        loyaltyCoupons: true,
        customers: { include: { visits: true, loyaltyLedgerEntries: true } },
      },
    });

    expect(org.storefrontConfigs).toHaveLength(1);
    expect(org.storefrontConfigs[0]).toMatchObject({
      slug: "casa-marea-roma",
      isPublished: true,
      pickupEnabled: true,
      deliveryEnabled: true,
      qrSelfOrderEnabled: true,
    });
    expect(org.storefrontConfigs[0]?.deliveryWebhookSecret).toBeTruthy();

    expect(org.deliveryZones).toHaveLength(2);
    const romaCondesa = org.deliveryZones.find(
      (z) => z.name === "Roma / Condesa",
    );
    const juarezCuauh = org.deliveryZones.find(
      (z) => z.name === "Juárez / Cuauhtémoc",
    );
    expect(romaCondesa).toMatchObject({
      postalCodes: ["06700", "06140"],
      feeCents: 3500,
      freeDeliveryOverCents: 45000,
    });
    expect(juarezCuauh).toMatchObject({
      postalCodes: ["06600", "06500"],
      feeCents: 4500,
    });

    expect(org.loyaltyPrograms).toHaveLength(1);
    expect(org.loyaltyPrograms[0]?.name).toBe("Club Marea");

    expect(org.loyaltyCoupons).toHaveLength(2);
    const bienvenido = org.loyaltyCoupons.find(
      (c) => c.code === "BIENVENIDO10",
    );
    const marea50 = org.loyaltyCoupons.find((c) => c.code === "MAREA50");
    expect(bienvenido).toMatchObject({
      discountType: CouponDiscountType.PERCENT,
      discountValue: 1000,
      isActive: true,
    });
    expect(marea50).toMatchObject({
      discountType: CouponDiscountType.FIXED_CENTS,
      discountValue: 5000,
      minOrderCents: 30000,
      isActive: true,
    });

    expect(org.customers).toHaveLength(4);
    expect(
      org.customers.every(
        (c) =>
          c.pointsBalance > 0 &&
          c.totalVisits > 0 &&
          c.visits.length > 0 &&
          c.loyaltyLedgerEntries.length > 0,
      ),
    ).toBe(true);
  });
});
