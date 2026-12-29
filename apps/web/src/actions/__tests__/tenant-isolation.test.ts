import { randomUUID } from "node:crypto";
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
import type { TenantSessionContext } from "@/lib/session";
import { closeCashSessionAction, registerCashMovementAction } from "../cash";
import { toggleMenuItemActiveAction } from "../catalog-items";
import { adjustCustomerPointsAction } from "../crm-customers";
import { getCustomerDetailAction, loadCrmWorkspaceData } from "../crm-queries";
import { resetEmployeePinAction, toggleEmployeeActiveAction } from "../employee";
import { loadFinanceWorkspaceData } from "../finance-queries";
import { settleOrderAction } from "../pos-checkout";
import { updateTableLayoutAction } from "../pos-floor";
import { addOrderItemAction } from "../pos-order-items";
import { openOrCreateOrderAction, updateOrderContextAction } from "../pos-orders";
import { fetchOrderDetailAction } from "../pos-refunds";
import { getAdminStorefrontWorkspaceBootstrap } from "../storefront-admin-actions";
import { getWaiterBootstrap } from "../waiter-queries";

type Restaurant = Awaited<ReturnType<typeof createRestaurant>>;

async function createRestaurant(name: string) {
  const tag = createId().slice(0, 10);
  const organization = await prisma.organization.create({
    data: { name: `${name} ${tag}`, slug: `iso-${tag}`, onboardingCompleted: true },
  });
  const organizationId = organization.id;
  const location = await prisma.location.create({
    data: { organizationId, name: `Sucursal ${tag}`, slug: `suc-${tag}`, isPrimary: true },
  });
  const branch = { organizationId, locationId: location.id };
  const user = await prisma.user.create({
    data: { name: `Dueño ${tag}`, email: `iso-${tag}@test.local` },
  });
  await prisma.member.create({ data: { organizationId, userId: user.id, role: "owner" } });
  const terminal = await prisma.posTerminalConfig.create({ data: { ...branch, name: "Caja" } });
  const cash = await prisma.paymentMethodConfig.create({
    data: { ...branch, name: "Efectivo", bucket: "CASH" },
  });
  await prisma.loyaltyProgram.create({ data: { organizationId, name: `Puntos ${tag}` } });
  const floor = await prisma.restaurantFloor.create({ data: { ...branch, name: "Salón" } });
  const createTable = (tableNumber: number) =>
    prisma.restaurantTable.create({
      data: {
        ...branch,
        floorId: floor.id,
        name: `Mesa ${tag}-${tableNumber}`,
        tableNumber,
        qrIdentifier: createId(),
      },
    });
  const [table, freeTable] = [await createTable(1), await createTable(2)];
  const category = await prisma.menuCategory.create({
    data: { organizationId, name: `Tacos ${tag}` },
  });
  const item = await prisma.menuItem.create({
    data: { organizationId, categoryId: category.id, name: `Pastor ${tag}`, basePriceCents: 5_000 },
  });
  const employee = await prisma.employee.create({
    data: { ...branch, fullName: `Mesera ${tag}`, posRole: "RESTRICTIVE" },
  });
  const customer = await prisma.customer.create({
    data: { organizationId, fullName: `Cliente ${tag}` },
  });
  const shift = await prisma.posSession.create({
    data: {
      ...branch,
      terminalConfigId: terminal.id,
      code: `S-${tag}`,
      openedByUserId: user.id,
      state: "OPENED",
    },
  });
  const orderId = createId();
  await prisma.posOrder.create({
    data: {
      ...branch,
      id: orderId,
      uuid: orderId,
      sessionId: shift.id,
      tableId: table.id,
      orderNumber: `T-${tag}`,
      dailyFolio: 1,
      ticketCode: "T1",
      state: "DRAFT",
      subtotalExclCents: 10_000,
      totalCents: 10_000,
    },
  });

  const ctx = {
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
  } as unknown as TenantSessionContext;

  return {
    tag,
    ctx,
    organizationId,
    userId: user.id,
    cashId: cash.id,
    tableId: table.id,
    freeTableId: freeTable.id,
    itemId: item.id,
    employeeId: employee.id,
    customerId: customer.id,
    shiftId: shift.id,
    orderId,
  };
}

function readState(r: Restaurant) {
  const where = { organizationId: r.organizationId };
  return Promise.all([
    prisma.posOrder.findMany({ where, include: { lines: true, payments: true } }),
    prisma.posSession.findMany({ where, include: { cashMovements: true } }),
    prisma.employee.findMany({ where }),
    prisma.menuItem.findMany({ where }),
    prisma.restaurantTable.findMany({ where, orderBy: { tableNumber: "asc" } }),
    prisma.customer.findMany({ where }),
    prisma.loyaltyLedgerEntry.findMany({ where }),
  ]);
}

/** Each action on the records of `target`; the last one closes the shift. */
const ACTIONS: readonly [string, (target: Restaurant, caller: Restaurant) => Promise<{ ok: boolean }>][] = [
  ["read a bill", (t) => fetchOrderDetailAction(t.orderId)],
  ["change a bill", (t) => updateOrderContextAction({ orderId: t.orderId, guestCount: 9 })],
  [
    "add a dish to a bill",
    (t, c) =>
      addOrderItemAction({
        orderId: t.orderId,
        menuItemId: c.itemId,
        qty: 1,
        selectedModifiers: [],
        comboSelections: [],
        discountBps: 0,
      }),
  ],
  [
    "sell a dish",
    (t, c) =>
      addOrderItemAction({
        orderId: c.orderId,
        menuItemId: t.itemId,
        qty: 1,
        selectedModifiers: [],
        comboSelections: [],
        discountBps: 0,
      }),
  ],
  [
    "charge a bill",
    (t, c) =>
      settleOrderAction({
        orderId: t.orderId,
        allowPartial: true,
        payments: [
          { paymentMethodId: c.cashId, amountCents: 100, tipCents: 0, clientPaymentUuid: randomUUID() },
        ],
      }),
  ],
  [
    "open a table",
    (t) => openOrCreateOrderAction({ serviceType: "DINE_IN", tableId: t.freeTableId, guestCount: 1 }),
  ],
  ["move a table", (t) => updateTableLayoutAction({ tableId: t.tableId, posX: 500, posY: 500 })],
  ["turn off a dish", (t) => toggleMenuItemActiveAction({ menuItemId: t.itemId, isActive: false })],
  ["read a customer", (t) => getCustomerDetailAction(t.customerId)],
  [
    "give points",
    (t) =>
      adjustCustomerPointsAction({
        customerId: t.customerId,
        direction: "ADD",
        points: 10,
        reason: "Prueba",
      }),
  ],
  ["change a PIN", (t) => resetEmployeePinAction({ employeeId: t.employeeId, pin: "482913" })],
  ["turn off an employee", (t) => toggleEmployeeActiveAction({ employeeId: t.employeeId, isActive: false })],
  [
    "take cash out",
    (t) =>
      registerCashMovementAction({
        sessionId: t.shiftId,
        type: "CASH_IN",
        amountCents: 100,
        reason: "Prueba",
      }),
  ],
];

const LOADERS: readonly [string, () => Promise<unknown>][] = [
  ["waiters", () => getWaiterBootstrap()],
  ["customers", () => loadCrmWorkspaceData()],
  ["finance", () => loadFinanceWorkspaceData("month")],
  ["online store settings", () => getAdminStorefrontWorkspaceBootstrap()],
];

describe("one restaurant cannot reach another", () => {
  let mine: Restaurant;
  let other: Restaurant;

  beforeAll(async () => {
    mine = await createRestaurant("Mío");
    other = await createRestaurant("Ajeno");
    mocks.ctx = mine.ctx;
  });

  afterAll(async () => {
    for (const r of [mine, other]) {
      if (!r) continue;
      const where = { organizationId: r.organizationId };
      await prisma.posOrder.deleteMany({ where });
      await prisma.posSession.deleteMany({ where });
      await prisma.organization.delete({ where: { id: r.organizationId } });
      await prisma.user.delete({ where: { id: r.userId } });
    }
    await prisma.$disconnect();
  });

  it.each(ACTIONS)("cannot %s of the other one", async (_name, run) => {
    const before = await readState(other);
    const result = await run(other, mine);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(other.tag);
    expect(await readState(other)).toEqual(before);
  });

  it("cannot close the shift of the other one", async () => {
    const result = await closeCashSessionAction({ sessionId: other.shiftId, closingCashCents: 0 });
    expect(result.ok).toBe(false);
    const shift = await prisma.posSession.findUniqueOrThrow({ where: { id: other.shiftId } });
    expect(shift.state).toBe("OPENED");
  });

  it.each(LOADERS)("only loads its own data for %s", async (_name, load) => {
    const data = JSON.stringify(await load());
    expect(data).toContain(mine.tag);
    expect(data).not.toContain(other.tag);
  });

  // Proves that the refusals above are about the owner and not about a malformed request.
  it.each(ACTIONS)("can %s of its own", async (_name, run) => {
    expect(await run(mine, mine)).toMatchObject({ ok: true });
  });

  describe.each(["waiter", "kitchen"] as const)("signed in as %s", (memberRole) => {
    beforeAll(() => {
      mocks.ctx = {
        ...mine.ctx,
        memberRole,
        tenantCtx: { ...mine.ctx.tenantCtx, role: memberRole },
      };
    });
    afterAll(() => {
      mocks.ctx = mine.ctx;
    });

    it.each(LOADERS.slice(1))("cannot load %s", async (_name, load) => {
      await expect(load()).rejects.toThrow("FORBIDDEN");
    });

    it("cannot manage people, the menu, points or customers", async () => {
      const results = await Promise.all([
        resetEmployeePinAction({ employeeId: mine.employeeId, pin: "482913" }),
        toggleEmployeeActiveAction({ employeeId: mine.employeeId, isActive: true }),
        toggleMenuItemActiveAction({ menuItemId: mine.itemId, isActive: true }),
        getCustomerDetailAction(mine.customerId),
        adjustCustomerPointsAction({
          customerId: mine.customerId,
          direction: "ADD",
          points: 10,
          reason: "Prueba",
        }),
      ]);
      expect(results.map((r) => r.ok)).toEqual([false, false, false, false, false]);
    });
  });
});
