import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Integration tests: like packages/db, they need a migrated TEST_DATABASE_URL.
const mocks = vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";
  return { ctx: null as unknown };
});

vi.mock("@/lib/session", () => ({
  requireTenantContext: async () => mocks.ctx,
  resolveRequiredActorUserId: async () => (mocks.ctx as { actorUserId: string }).actorUserId,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/server", () => ({ after: () => undefined }));

import { createId, prisma } from "@dolphin/db";
import { setUpNewBranch } from "@/lib/branch-setup";
import { kdsBumpReadyAction } from "../kds";
import { kdsActiveOrderWhere } from "../kds-queries";
import { setKitchenScreensAction, upsertKitchenStationAction } from "../kitchens";
import { sendKitchenDeltaAction } from "../pos-kitchen";
import { addOrderItemAction } from "../pos-order-items";
import { updateBranchSettingsAction, updatePaymentMethodAction } from "../settings";

const tag = createId().slice(0, 10);
let organizationId: string;
let branch: { organizationId: string; locationId: string };
let printerId: string;
let hotId: string;
let coldId: string;
let tacoId: string;
let saladId: string;

async function createKitchen(name: string, categoryId: string): Promise<string> {
  const res = await upsertKitchenStationAction({
    name,
    printerId: null,
    usesScreen: true,
    categoryIds: [categoryId],
    workMode: "TEAM",
    isActive: true,
  });
  if (!res.ok) throw new Error(res.error);
  return res.data.stationId;
}

async function createDish(name: string): Promise<{ id: string; categoryId: string }> {
  const category = await prisma.menuCategory.create({ data: { organizationId, name } });
  const dish = await prisma.menuItem.create({
    data: { organizationId, categoryId: category.id, name, basePriceCents: 10_000 },
  });
  return { id: dish.id, categoryId: category.id };
}

async function sendOrder(menuItemIds: string[], source: "POS" | "STOREFRONT" = "POS") {
  const id = createId();
  await prisma.posOrder.create({
    data: {
      ...branch,
      id,
      uuid: id,
      orderNumber: `T-${id}`,
      dailyFolio: 1,
      ticketCode: "T1",
      state: "DRAFT",
      source,
    },
  });
  for (const menuItemId of menuItemIds) {
    const added = await addOrderItemAction({
      orderId: id,
      menuItemId,
      qty: 2,
      selectedModifiers: [],
      comboSelections: [],
    });
    if (!added.ok) throw new Error(added.error);
  }
  const sent = await sendKitchenDeltaAction({ orderId: id });
  if (!sent.ok) throw new Error(sent.error);
  return id;
}

async function isOnScreen(orderId: string): Promise<boolean> {
  const where = { ...kdsActiveOrderWhere(branch.locationId), id: orderId };
  return (await prisma.posOrder.count({ where })) > 0;
}

async function clearScreens(): Promise<void> {
  await prisma.posOrder.updateMany({
    where: { locationId: branch.locationId },
    data: { state: "CANCELLED" },
  });
}

beforeAll(async () => {
  const user = await prisma.user.create({
    data: { id: createId(), name: "Dueño", email: `salida-${tag}@test.mx` },
  });
  const organization = await prisma.organization.create({
    data: { name: "Salida", slug: `salida-${tag}`, onboardingCompleted: true },
  });
  organizationId = organization.id;
  const location = await prisma.location.create({
    data: { organizationId, name: "Centro", slug: `centro-${tag}`, postalCode: "22000" },
  });
  branch = { organizationId, locationId: location.id };
  mocks.ctx = {
    sessionId: "test",
    user: { id: user.id, name: user.name, email: user.email, image: null },
    organization,
    memberRole: "owner",
    location,
    locations: [location],
    operator: null,
    isStaffSession: false,
    actorUserId: user.id,
    tenantCtx: { ...branch, userId: user.id, role: "owner" },
  };

  await prisma.$transaction((tx) => setUpNewBranch(tx, { ...branch, taxZone: "GENERAL_16" }));
  const taco = await createDish("Tacos");
  const salad = await createDish("Ensaladas");
  tacoId = taco.id;
  saladId = salad.id;
  await prisma.kitchenStation.deleteMany({ where: { locationId: branch.locationId } });
  hotId = await createKitchen("Caliente", taco.categoryId);
  coldId = await createKitchen("Fría", salad.categoryId);
});

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } });
  await prisma.$disconnect();
});

describe("a new branch", () => {
  it("can charge from the start, with its own IVA", async () => {
    const other = await prisma.location.create({
      data: { organizationId, name: "Tijuana", slug: `tijuana-${tag}`, taxZone: "BORDER_8" },
    });
    await prisma.$transaction((tx) =>
      setUpNewBranch(tx, { organizationId, locationId: other.id, taxZone: "BORDER_8" }),
    );
    // Taxes belong to the restaurant: the second branch reuses them.
    expect(await prisma.tax.count({ where: { organizationId } })).toBe(4);
    const register = await prisma.posTerminalConfig.findFirstOrThrow({
      where: { locationId: other.id },
      include: { defaultFiscalPosition: { include: { taxMaps: true } } },
    });
    expect(register.defaultFiscalPosition?.taxMaps).toHaveLength(1);
    const methods = await prisma.paymentMethodConfig.findMany({
      where: { locationId: other.id },
      orderBy: { sequence: "asc" },
    });
    expect(methods.map((method) => method.name)).toEqual(["Efectivo", "Tarjeta", "Transferencia"]);
    expect(await prisma.kitchenStation.count({ where: { locationId: other.id } })).toBe(1);
  });

  it("changes the register's IVA together with the branch", async () => {
    const settings = {
      organizationName: "Salida",
      name: "Centro",
      phone: "",
      address: "Calle 1",
      postalCode: "22000",
    };
    const register = () =>
      prisma.posTerminalConfig.findFirstOrThrow({ where: { locationId: branch.locationId } });
    expect(await updateBranchSettingsAction({ ...settings, taxZone: "BORDER_8" })).toMatchObject({
      ok: true,
    });
    expect((await register()).defaultFiscalPositionId).not.toBeNull();

    const ctx = mocks.ctx as { location: object };
    mocks.ctx = { ...ctx, location: { ...ctx.location, taxZone: "BORDER_8" } };
    await updateBranchSettingsAction({ ...settings, taxZone: "GENERAL_16" });
    mocks.ctx = ctx;
    expect((await register()).defaultFiscalPositionId).toBeNull();
  });

  it("keeps at least one way to pay", async () => {
    const methods = await prisma.paymentMethodConfig.findMany({
      where: { locationId: branch.locationId },
    });
    const results = [];
    for (const { id, name } of methods) {
      results.push((await updatePaymentMethodAction({ id, name, isActive: false })).ok);
    }
    expect(results).toEqual([true, true, false]);
  });
});

describe("kitchens with screen, paper or both", () => {
  it("prints nothing while there are no printers", async () => {
    const orderId = await sendOrder([tacoId, saladId]);
    expect(await isOnScreen(orderId)).toBe(true);
    expect(await prisma.printJob.count({ where: { orderId } })).toBe(0);
    await clearScreens();
  });

  it("asks for a printer before turning the screens off", async () => {
    expect(await setKitchenScreensAction({ usesScreens: false })).toMatchObject({
      ok: false,
      error: "Primero elige una impresora encendida para: Caliente, Fría.",
    });
    const printer = await prisma.kitchenPrinter.create({
      data: {
        ...branch,
        name: "Caliente",
        useType: "PREPARATION",
        driverType: "BROWSER",
      },
    });
    printerId = printer.id;
  });

  it("does not take the screen away from a kitchen with pending orders", async () => {
    const paper = {
      id: hotId,
      name: "Caliente",
      printerId,
      usesScreen: false,
      workMode: "TEAM" as const,
      isActive: true,
      categoryIds: (
        await prisma.kitchenStationRoute.findMany({ where: { stationId: hotId } })
      ).flatMap((route) => route.categoryId ?? []),
    };
    await sendOrder([tacoId]);
    expect(await upsertKitchenStationAction(paper)).toMatchObject({
      ok: false,
      error: expect.stringContaining("antes de quitarle la pantalla"),
    });
    await clearScreens();
    expect((await upsertKitchenStationAction(paper)).ok).toBe(true);
  });

  it("waits only for the kitchen that has a screen", async () => {
    const orderId = await sendOrder([tacoId, saladId]);
    const jobs = await prisma.printJob.findMany({ where: { orderId } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ printerId });
    expect(jobs[0]?.payloadText).toMatch(/tacos/i);
    expect(jobs[0]?.payloadText).not.toMatch(/ensaladas/i);
    expect(await isOnScreen(orderId)).toBe(true);

    const salad = await prisma.posOrderLine.findFirstOrThrow({
      where: { orderId, menuItemId: saladId },
    });
    expect(Number(salad.completedQty)).toBe(0);
    const ready = await kdsBumpReadyAction({ orderId, stationId: coldId });
    expect(ready.ok && ready.data.ticket.kdsStatus).toBe("READY");
    await clearScreens();
  });

  it("keeps an all-paper order off the screens until a dish needs one", async () => {
    const orderId = await sendOrder([tacoId]);
    expect(await isOnScreen(orderId)).toBe(false);

    await addOrderItemAction({
      orderId,
      menuItemId: saladId,
      qty: 1,
      selectedModifiers: [],
      comboSelections: [],
    });
    await sendKitchenDeltaAction({ orderId });
    expect(await isOnScreen(orderId)).toBe(true);
    await clearScreens();
  });

  it("keeps online orders on screen, so the customer is told when they are ready", async () => {
    const orderId = await sendOrder([tacoId], "STOREFRONT");
    expect(await isOnScreen(orderId)).toBe(true);
    expect(await prisma.printJob.count({ where: { orderId } })).toBe(1);
    await clearScreens();
  });

  it("never gives a paper kitchen's dishes to one cook", async () => {
    const cook = await prisma.employee.create({
      data: { ...branch, fullName: "Luis", posRole: "KITCHEN" },
    });
    await prisma.shiftAssignment.create({
      data: {
        ...branch,
        employeeId: cook.id,
        kitchenStationId: hotId,
        shiftDate: new Date(new Date().toISOString().slice(0, 10)),
        startsAt: new Date(Date.now() - 3_600_000),
        endsAt: new Date(Date.now() + 3_600_000),
      },
    });
    await prisma.kitchenStation.update({ where: { id: hotId }, data: { workMode: "AUTO_ASSIGN" } });
    const orderId = await sendOrder([tacoId], "STOREFRONT");
    const dish = await prisma.posOrderLine.findFirstOrThrow({ where: { orderId } });
    expect(dish.takenByEmployeeId).toBeNull();
    const ready = await kdsBumpReadyAction({ orderId });
    expect(ready.ok && ready.data.ticket.kdsStatus).toBe("READY");
    await clearScreens();
  });

  it("goes back to the screen when its printer is deleted", async () => {
    await prisma.kitchenPrinter.delete({ where: { id: printerId } });
    const orderId = await sendOrder([tacoId]);
    expect(await isOnScreen(orderId)).toBe(true);
  });
});
