import { type PrismaClient } from "@prisma/client";
import { prisma } from "./client";
import { seedCatalogData } from "./seed/catalog";
import { seedCoreData } from "./seed/core";
import { seedSampleOrders } from "./seed/orders";
import { seedPosSetup } from "./seed/pos-setup";
import { seedCrmAndStorefrontData } from "./seed/seed-crm-storefront";
import { seedFinanceAndHrData } from "./seed/seed-finance-hr";
import { seedInventoryData } from "./seed/seed-inventory";
import { seedTaxesAndPricing } from "./seed/taxes";
import type { SeedResult } from "./seed/types";

export { DEMO_ORGANIZATION_SLUG } from "./seed/core";
export type { SeedResult } from "./seed/types";

/**
 * Idempotent demo seed for Casa Marea Demo (Mexican multi-branch restaurant).
 */
export async function seedDemoData(
  client: PrismaClient = prisma,
): Promise<SeedResult> {
  const core = await seedCoreData(client);
  const taxes = await seedTaxesAndPricing(
    client,
    core.organizationId,
    core.locationIds,
  );
  const catalog = await seedCatalogData(
    client,
    core.organizationId,
    taxes.taxIds,
  );
  const posSetup = await seedPosSetup(
    client,
    core.organizationId,
    core.locationIds,
    taxes.fiscalPositionIds,
    taxes.pricelistIds,
    catalog.categoryIds,
  );
  const orders = await seedSampleOrders(
    client,
    core.organizationId,
    core.locationIds,
    core.userIds,
    core.employeeIds,
    posSetup.terminalIds,
    posSetup.tableIds,
    catalog.menuItemIds,
    posSetup.paymentMethodIds,
    posSetup.printerIds,
  );
  const inventory = await seedInventoryData(
    client,
    core.organizationId,
    core.locationIds,
    core.userIds,
    catalog.menuItemIds,
  );
  const crmStorefront = await seedCrmAndStorefrontData(
    client,
    core.organizationId,
    core.locationIds,
    orders.orderIds,
  );
  const financeHr = await seedFinanceAndHrData(
    client,
    core.organizationId,
    core.locationIds,
    core.userIds,
    core.employeeIds,
    orders.sessionIds,
    orders.orderIds,
  );

  const existingSeedAudit = await client.auditLog.findFirst({
    where: {
      organizationId: core.organizationId,
      action: "seed.initialized",
      entityType: "Organization",
      entityId: core.organizationId,
    },
    select: { id: true },
  });

  if (!existingSeedAudit) {
    await client.auditLog.create({
      data: {
        organizationId: core.organizationId,
        locationId: core.locationIds["roma-norte"] ?? null,
        actorUserId: core.userIds["sofia@casamarea.mx"] ?? null,
        action: "seed.initialized",
        entityType: "Organization",
        entityId: core.organizationId,
        metadata: {
          locations: Object.keys(core.locationIds),
          employeeCount: Object.keys(core.employeeIds).length,
          menuItemCount: Object.keys(catalog.menuItemIds).length,
          tableCount: Object.keys(posSetup.tableIds).length,
          orderCount: Object.keys(orders.orderIds).length,
          inventoryItemCount: Object.keys(inventory.inventoryItemIds).length,
          recipeCount: Object.keys(inventory.recipeIds).length,
          customerCount: Object.keys(crmStorefront.customerIds).length,
          deliveryZoneCount: Object.keys(crmStorefront.deliveryZoneIds).length,
          ledgerAccountCount: Object.keys(financeHr.ledgerAccountIds).length,
          journalCount: Object.keys(financeHr.journalIds).length,
          accountMoveCount: Object.keys(financeHr.accountMoveIds).length,
          expenseClaimCount: Object.keys(financeHr.expenseClaimIds).length,
          shiftScheduleCount: Object.keys(financeHr.shiftScheduleIds).length,
          attendanceRecordCount: Object.keys(financeHr.attendanceRecordIds).length,
        },
      },
    });
  }

  return {
    organizationId: core.organizationId,
    locationIds: core.locationIds,
    userIds: core.userIds,
    employeeIds: core.employeeIds,
    taxIds: taxes.taxIds,
    fiscalPositionIds: taxes.fiscalPositionIds,
    pricelistIds: taxes.pricelistIds,
    courseTemplateIds: catalog.courseTemplateIds,
    categoryIds: catalog.categoryIds,
    menuItemIds: catalog.menuItemIds,
    floorIds: posSetup.floorIds,
    tableIds: posSetup.tableIds,
    terminalIds: posSetup.terminalIds,
    paymentMethodIds: posSetup.paymentMethodIds,
    printerIds: posSetup.printerIds,
    sessionIds: orders.sessionIds,
    orderIds: orders.orderIds,
    uomIds: inventory.uomIds,
    storageZoneIds: inventory.storageZoneIds,
    wasteReasonIds: inventory.wasteReasonIds,
    inventoryItemIds: inventory.inventoryItemIds,
    recipeIds: inventory.recipeIds,
    supplierIds: inventory.supplierIds,
    purchaseOrderIds: inventory.purchaseOrderIds,
    storefrontConfigIds: crmStorefront.storefrontConfigIds,
    deliveryZoneIds: crmStorefront.deliveryZoneIds,
    loyaltyProgramIds: crmStorefront.loyaltyProgramIds,
    loyaltyCouponIds: crmStorefront.loyaltyCouponIds,
    customerIds: crmStorefront.customerIds,
    fiscalConfigId: financeHr.fiscalConfigId,
    ledgerAccountIds: financeHr.ledgerAccountIds,
    journalIds: financeHr.journalIds,
    accountMoveIds: financeHr.accountMoveIds,
    expenseClaimIds: financeHr.expenseClaimIds,
    selfInvoiceTokenIds: financeHr.selfInvoiceTokenIds,
    shiftScheduleIds: financeHr.shiftScheduleIds,
    attendanceRecordIds: financeHr.attendanceRecordIds,
  };
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("/src/seed.ts") ||
    process.argv[1].endsWith("\\src\\seed.ts"));

if (isDirectExecution) {
  seedDemoData()
    .then((result) => {
      console.info(
        `Seeded Casa Marea Demo (${result.organizationId}): ${Object.keys(result.locationIds).length} locations, ${Object.keys(result.menuItemIds).length} menu items, ${Object.keys(result.inventoryItemIds).length} inventory items, ${Object.keys(result.recipeIds).length} recipes, ${Object.keys(result.customerIds).length} customers, ${Object.keys(result.deliveryZoneIds).length} delivery zones, ${Object.keys(result.ledgerAccountIds).length} SAT accounts, ${Object.keys(result.journalIds).length} journals.`,
      );
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
