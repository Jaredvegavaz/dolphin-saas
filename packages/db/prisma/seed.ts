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
const { DEMO_ORGANIZATION_SLUG, seedDemoData } = await import("../src/seed");

const client = createPrismaClient();

/** Preview builds pass `--if-empty`, so what people tried in the demo survives the next build. */
async function isAlreadySeeded(): Promise<boolean> {
  if (!process.argv.includes("--if-empty")) return false;
  const where = { slug: DEMO_ORGANIZATION_SLUG };
  return (await client.organization.count({ where })) > 0;
}

isAlreadySeeded()
  .then((seeded) => (seeded ? null : seedDemoData(client)))
  .then((result) => {
    if (!result) return console.info("Casa Marea Demo is already there; nothing to seed.");
    console.info(
      `Seeded Casa Marea Demo (${result.organizationId}) with ${Object.keys(result.locationIds).length} locations, ${Object.keys(result.menuItemIds).length} menu items, ${Object.keys(result.tableIds).length} tables, ${Object.keys(result.orderIds).length} orders, ${Object.keys(result.inventoryItemIds).length} inventory items, ${Object.keys(result.recipeIds).length} recipes, ${Object.keys(result.customerIds).length} customers, ${Object.keys(result.deliveryZoneIds).length} delivery zones, ${Object.keys(result.ledgerAccountIds).length} SAT accounts, ${Object.keys(result.journalIds).length} journals, ${Object.keys(result.expenseClaimIds).length} expenses, ${Object.keys(result.shiftScheduleIds).length} shift schedules, ${Object.keys(result.attendanceRecordIds).length} attendance records.`,
    );
  })
  .finally(async () => {
    await client.$disconnect();
  });
