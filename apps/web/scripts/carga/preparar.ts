/** Fills an empty database with invented restaurants for the load test. See LEEME.md. */
import { writeFileSync } from "node:fs";
import { createId, prisma, withTenantTransaction, type EmployeePosRole } from "@dolphin/db";
import { setUpNewBranch } from "@/lib/branch-setup";
import { signStaffSessionCookie, STAFF_SESSION_COOKIE_NAME } from "@/lib/staff-session";

const RESTAURANTS = Number(process.argv[2] ?? 100);
const OUTPUT = process.argv[3] ?? "restaurantes.json";
const TABLES = 16;
const DISHES = 40;
const HOURS_8 = 8 * 60 * 60;

if (!/\/dolphin_carga(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Esta prueba solo se corre sobre una base llamada dolphin_carga");
}

const STAFF: readonly { role: EmployeePosRole; screen: string }[] = [
  { role: "CASHIER", screen: "caja" },
  { role: "SUPERVISED", screen: "mesero" },
  { role: "SUPERVISED", screen: "mesero" },
  { role: "KITCHEN", screen: "cocina" },
  { role: "KITCHEN", screen: "cocina" },
];

async function createRestaurant(index: number) {
  const organization = await prisma.organization.create({
    data: { name: `Carga ${index}`, slug: `carga-${index}`, onboardingCompleted: true },
  });
  const organizationId = organization.id;
  const user = await prisma.user.create({
    data: { name: `Carga ${index}`, email: `carga-${index}@prueba.invalid` },
  });
  const location = await prisma.location.create({
    data: { organizationId, name: "Matriz", slug: "matriz", isPrimary: true, isOpen: true },
  });
  const locationId = location.id;

  return withTenantTransaction({ organizationId, locationId, userId: user.id }, async (tx) => {
    await setUpNewBranch(tx, { organizationId, locationId, taxZone: "GENERAL_16" });
    const category = await tx.menuCategory.create({ data: { organizationId, name: "Todo" } });
    const dishes = Array.from({ length: DISHES }, (_, dish) => ({
      id: createId(),
      organizationId,
      categoryId: category.id,
      name: `Platillo ${dish + 1}`,
      basePriceCents: 8_000 + dish * 500,
      costCents: 3_000,
    }));
    await tx.menuItem.createMany({ data: dishes });
    const floor = await tx.restaurantFloor.create({
      data: { organizationId, locationId, name: "Salón" },
    });
    const tables = Array.from({ length: TABLES }, (_, table) => ({
      id: createId(),
      organizationId,
      locationId,
      floorId: floor.id,
      name: `Mesa ${table + 1}`,
      tableNumber: table + 1,
      qrIdentifier: createId(),
    }));
    await tx.restaurantTable.createMany({ data: tables });
    const terminal = await tx.posTerminalConfig.findFirstOrThrow({ where: { locationId } });
    await tx.posSession.create({
      data: {
        organizationId,
        locationId,
        terminalConfigId: terminal.id,
        code: "CARGA-1",
        openedByUserId: user.id,
        state: "OPENED",
      },
    });
    const methods = await tx.paymentMethodConfig.findMany({ where: { locationId } });
    const screens = [];
    for (const [position, { role, screen }] of STAFF.entries()) {
      const employee = await tx.employee.create({
        data: { organizationId, locationId, fullName: `Persona ${position + 1}`, posRole: role },
      });
      const cookie = signStaffSessionCookie({
        employeeId: employee.id,
        organizationId,
        locationId,
        sessionVersion: employee.sessionVersion,
        exp: Math.floor(Date.now() / 1000) + HOURS_8,
      });
      screens.push({ screen, cookie: `${STAFF_SESSION_COOKIE_NAME}=${cookie}` });
    }
    return {
      screens,
      dishIds: dishes.map((dish) => dish.id),
      tableIds: tables.map((table) => table.id),
      cardMethodId: (methods.find((method) => method.bucket === "CARD") ?? methods[0])?.id,
    };
  });
}

async function main() {
  const restaurants = [];
  for (let index = 1; index <= RESTAURANTS; index += 1) {
    restaurants.push(await createRestaurant(index));
  }
  writeFileSync(OUTPUT, JSON.stringify(restaurants), { mode: 0o600 });
  console.log(`${restaurants.length} restaurantes listos en ${OUTPUT}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
