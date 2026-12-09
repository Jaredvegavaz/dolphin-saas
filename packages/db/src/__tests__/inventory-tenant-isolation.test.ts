import { PurchaseOrderState, type PrismaClient } from "@prisma/client";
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
  createInventoryFixtures,
  type InventoryTenantFixtures,
} from "./helpers/inventory-fixtures";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";

const INVENTORY_TABLES = [
  "UnitOfMeasure",
  "InventoryItem",
  "ItemUomAlias",
  "BranchItemState",
  "StorageZone",
  "StockBalance",
  "WasteReasonTag",
  "StockMove",
  "StockCountSession",
  "StockCountLine",
  "Recipe",
  "RecipeLine",
  "PrepBatchOrder",
  "Supplier",
  "SupplierPriceEntry",
  "ReorderRule",
  "PurchaseOrder",
  "PurchaseOrderLine",
  "GoodsReceipt",
  "GoodsReceiptLine",
] as const;

type InventoryTable = (typeof INVENTORY_TABLES)[number];

function tableIdMap(f: InventoryTenantFixtures): Record<InventoryTable, string> {
  return {
    UnitOfMeasure: f.uomId,
    InventoryItem: f.itemId,
    ItemUomAlias: f.itemUomAliasId,
    BranchItemState: f.branchItemStateId,
    StorageZone: f.zoneId,
    StockBalance: f.stockBalanceId,
    WasteReasonTag: f.wasteReasonId,
    StockMove: f.stockMoveId,
    StockCountSession: f.stockCountSessionId,
    StockCountLine: f.stockCountLineId,
    Recipe: f.recipeId,
    RecipeLine: f.recipeLineId,
    PrepBatchOrder: f.prepBatchOrderId,
    Supplier: f.supplierId,
    SupplierPriceEntry: f.supplierPriceEntryId,
    ReorderRule: f.reorderRuleId,
    PurchaseOrder: f.purchaseOrderId,
    PurchaseOrderLine: f.purchaseOrderLineId,
    GoodsReceipt: f.goodsReceiptId,
    GoodsReceiptLine: f.goodsReceiptLineId,
  };
}

describe("Inventory, recipes, waste, cycle counts & purchasing tenant isolation", () => {
  let testPrisma: PrismaClient;
  const suffixA = createId().slice(0, 8);
  const suffixB = createId().slice(0, 8);
  let tenantA: InventoryTenantFixtures;
  let tenantB: InventoryTenantFixtures;

  beforeAll(async () => {
    testPrisma = createPrismaClient(TEST_DB_URL);
    tenantA = await createInventoryFixtures(testPrisma, `a-${suffixA}`);
    tenantB = await createInventoryFixtures(testPrisma, `b-${suffixB}`);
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

  it("isolates inventory, recipe, count, and purchasing queries/writes via getTenantDb", async () => {
    const dbA = getTenantDb({ organizationId: tenantA.orgId }, testPrisma);

    expect((await dbA.unitOfMeasure.findMany()).map((r) => r.id)).toEqual([tenantA.uomId]);
    expect((await dbA.inventoryItem.findMany()).map((r) => r.id)).toEqual([tenantA.itemId]);
    expect((await dbA.branchItemState.findMany()).map((r) => r.id)).toEqual([tenantA.branchItemStateId]);
    expect((await dbA.stockBalance.findMany()).map((r) => r.id)).toEqual([tenantA.stockBalanceId]);
    expect((await dbA.wasteReasonTag.findMany()).map((r) => r.id)).toEqual([tenantA.wasteReasonId]);
    expect((await dbA.stockMove.findMany()).map((r) => r.id)).toEqual([tenantA.stockMoveId]);
    expect((await dbA.stockCountSession.findMany()).map((r) => r.id)).toEqual([tenantA.stockCountSessionId]);
    expect((await dbA.recipe.findMany()).map((r) => r.id)).toEqual([tenantA.recipeId]);
    expect((await dbA.prepBatchOrder.findMany()).map((r) => r.id)).toEqual([tenantA.prepBatchOrderId]);
    expect((await dbA.supplier.findMany()).map((r) => r.id)).toEqual([tenantA.supplierId]);
    expect((await dbA.reorderRule.findMany()).map((r) => r.id)).toEqual([tenantA.reorderRuleId]);
    expect((await dbA.purchaseOrder.findMany()).map((r) => r.id)).toEqual([tenantA.purchaseOrderId]);
    expect((await dbA.goodsReceipt.findMany()).map((r) => r.id)).toEqual([tenantA.goodsReceiptId]);

    expect(await dbA.inventoryItem.findUnique({ where: { id: tenantB.itemId } })).toBeNull();
    expect(await dbA.recipe.findUnique({ where: { id: tenantB.recipeId } })).toBeNull();
    expect(await dbA.purchaseOrder.findUnique({ where: { id: tenantB.purchaseOrderId } })).toBeNull();
    expect(await dbA.stockCountSession.findUnique({ where: { id: tenantB.stockCountSessionId } })).toBeNull();

    await expect(
      dbA.inventoryItem.findUniqueOrThrow({ where: { id: tenantB.itemId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.inventoryItem.update({ where: { id: tenantB.itemId }, data: { name: "Hacked" } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.supplier.update({ where: { id: tenantB.supplierId }, data: { name: "Hacked" } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.purchaseOrder.delete({ where: { id: tenantB.purchaseOrderId } }),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      dbA.goodsReceipt.delete({ where: { id: tenantB.goodsReceiptId } }),
    ).rejects.toThrow(TenantIsolationError);

    // Cross-branch locationId injection and cross-tenant orgId injection are blocked
    await expect(
      dbA.purchaseOrder.create({
        data: {
          organizationId: tenantA.orgId,
          locationId: tenantB.locId,
          supplierId: tenantA.supplierId,
          orderNumber: `SPOOF-${createId()}`,
          createdByUserId: tenantA.userId,
        },
      }),
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      dbA.wasteReasonTag.create({
        data: {
          organizationId: tenantB.orgId,
          name: `Spoof ${createId()}`,
        },
      }),
    ).rejects.toThrow(TenantIsolationError);
  });

  it("enforces raw SQL PostgreSQL RLS across all 20 inventory and purchasing tables", async () => {
    const expectedA = tableIdMap(tenantA);
    const forbiddenB = tableIdMap(tenantB);

    await withTenantTransaction(
      { organizationId: tenantA.orgId, locationId: tenantA.locId },
      async (tx) => {
        for (const table of INVENTORY_TABLES) {
          const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            `SELECT id FROM "${table}"`,
          );
          const ids = rows.map((r) => r.id);
          expect(ids).toContain(expectedA[table]);
          expect(ids).not.toContain(forbiddenB[table]);
        }

        expect(
          await tx.$executeRaw`UPDATE "InventoryItem" SET "name" = 'RLS' WHERE "id" = ${tenantB.itemId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "Recipe" SET "name" = 'RLS' WHERE "id" = ${tenantB.recipeId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`UPDATE "PurchaseOrder" SET "notes" = 'RLS' WHERE "id" = ${tenantB.purchaseOrderId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "StockCountSession" WHERE "id" = ${tenantB.stockCountSessionId}`,
        ).toBe(0);
        expect(
          await tx.$executeRaw`DELETE FROM "GoodsReceipt" WHERE "id" = ${tenantB.goodsReceiptId}`,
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
            INSERT INTO "WasteReasonTag" ("id", "organizationId", "name", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, 'Spoof', NOW())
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
            INSERT INTO "Supplier" ("id", "organizationId", "name", "updatedAt")
            VALUES (${createId()}, ${tenantB.orgId}, 'Spoof Supplier', NOW())
          `;
        },
        testPrisma,
      ),
    ).rejects.toThrow(/row-level security/i);

    // Fail-closed when app.current_organization_id is unset under dolphin_app
    const visibleWithoutOrg = await testPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE dolphin_app`;
      const items = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "InventoryItem"`;
      const orders = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "PurchaseOrder"`;
      return [...items, ...orders];
    });
    expect(visibleWithoutOrg).toEqual([]);
  });

  it("populates Casa Marea Demo inventory, recipes, and purchasing idempotently", async () => {
    const first = await seedDemoData(testPrisma);
    const second = await seedDemoData(testPrisma);

    expect(second.uomIds).toEqual(first.uomIds);
    expect(second.storageZoneIds).toEqual(first.storageZoneIds);
    expect(second.inventoryItemIds).toEqual(first.inventoryItemIds);
    expect(second.recipeIds).toEqual(first.recipeIds);
    expect(second.supplierIds).toEqual(first.supplierIds);
    expect(second.purchaseOrderIds).toEqual(first.purchaseOrderIds);

    const org = await testPrisma.organization.findUniqueOrThrow({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      include: {
        unitsOfMeasure: true,
        storageZones: true,
        wasteReasonTags: true,
        inventoryItems: true,
        stockBalances: true,
        branchItemStates: true,
        recipes: { include: { lines: true } },
        suppliers: true,
        supplierPriceEntries: true,
        reorderRules: true,
        purchaseOrders: { include: { lines: true } },
      },
    });

    expect(org.unitsOfMeasure.map((u) => u.symbol).sort()).toEqual(
      ["Caja 12pz", "L", "g", "kg", "ml", "pieza"].sort(),
    );
    expect(org.storageZones).toHaveLength(9);
    expect(org.wasteReasonTags).toHaveLength(4);
    expect(org.inventoryItems).toHaveLength(10);
    expect(org.stockBalances).toHaveLength(10);
    expect(org.branchItemStates).toHaveLength(10);
    expect(org.recipes).toHaveLength(3);
    expect(org.recipes.every((r) => r.menuItemId !== null && r.lines.length > 0)).toBe(true);
    expect(org.suppliers).toHaveLength(2);
    expect(org.supplierPriceEntries).toHaveLength(10);
    expect(org.reorderRules).toHaveLength(10);
    expect(org.purchaseOrders).toHaveLength(1);
    expect(org.purchaseOrders[0]?.state).toBe(PurchaseOrderState.CONFIRMED);
    expect(org.purchaseOrders[0]?.lines).toHaveLength(2);
  });
});
