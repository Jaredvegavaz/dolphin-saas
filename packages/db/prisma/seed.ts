import { prisma } from "../src/client";
import { seedDemoData } from "../src/seed";

seedDemoData(prisma)
  .then((result) => {
    console.info(
      `Seeded Casa Marea Demo (${result.organizationId}) with ${Object.keys(result.locationIds).length} locations and ${Object.keys(result.employeeIds).length} employees.`,
    );
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
