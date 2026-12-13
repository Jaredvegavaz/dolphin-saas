import { existsSync } from "node:fs";
import { resolve } from "node:path";

if (!process.env.DATABASE_URL) {
  const candidates = [resolve(".env"), resolve("../..", ".env")];
  for (const envPath of candidates) {
    if (existsSync(envPath)) {
      process.loadEnvFile(envPath);
      break;
    }
  }
}

const { createPrismaClient } = await import("../src/client");
const { seedDemoData } = await import("../src/seed");

const client = createPrismaClient();

seedDemoData(client)
  .then((result) => {
    console.info(
      `Seeded Casa Marea Demo (${result.organizationId}) with ${Object.keys(result.locationIds).length} locations, ${Object.keys(result.menuItemIds).length} menu items, ${Object.keys(result.tableIds).length} tables, ${Object.keys(result.orderIds).length} orders, ${Object.keys(result.inventoryItemIds).length} inventory items, ${Object.keys(result.recipeIds).length} recipes, ${Object.keys(result.customerIds).length} customers, ${Object.keys(result.deliveryZoneIds).length} delivery zones, ${Object.keys(result.ledgerAccountIds).length} SAT accounts, ${Object.keys(result.journalIds).length} journals, ${Object.keys(result.expenseClaimIds).length} expenses, ${Object.keys(result.shiftScheduleIds).length} shift schedules, ${Object.keys(result.attendanceRecordIds).length} attendance records.`,
    );
  })
  .finally(async () => {
    await client.$disconnect();
  });
