import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Integration tests: like packages/db, they need a migrated TEST_DATABASE_URL.
const mocks = vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";
  return { ctx: null as unknown };
});

vi.mock("@/lib/session", () => ({
  requireTenantContext: async () => mocks.ctx,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/server", () => ({ after: () => undefined }));

import { createId, prisma } from "@dolphin/db";
import type { TenantSessionContext } from "@/lib/session";
import { closeCashSessionAction, registerCashMovementAction } from "../cash";
import { settleOrderAction } from "../pos-checkout";
import { openOrCreateOrderAction, updateOrderContextAction } from "../pos-orders";
import { mergeTablesAction } from "../pos-table-transfer";
import { openWaiterTableAction } from "../waiter-order-actions";

const tag = createId().slice(0, 10);
const ORDER_CENTS = 30_000;

describe("order, table and shift race conditions", () => {
  let organizationId: string;
  let locationId: string;
  let userId: string;
  let terminalId: string;
  let cashId: string;
  let cardId: string;
  let sessionId: string;
  let floorId: string;
  let tableNumber = 0;

  beforeAll(async () => {
    const organization = await prisma.organization.create({
      data: { name: `Shift ${tag}`, slug: `shift-${tag}`, onboardingCompleted: true },
    });
    organizationId = organization.id;
    const location = await prisma.location.create({
      data: { organizationId, name: "Centro", slug: `centro-${tag}`, isPrimary: true },
    });
    locationId = location.id;
    const user = await prisma.user.create({
      data: { name: "Dueña", email: `shift-${tag}@test.local` },
    });
    userId = user.id;
    terminalId = (
      await prisma.posTerminalConfig.create({
        data: { organizationId, locationId, name: "Caja 1" },
      })
    ).id;
    floorId = (
      await prisma.restaurantFloor.create({ data: { organizationId, locationId, name: "Salón" } })
    ).id;
    const createMethod = (name: string, bucket: "CASH" | "CARD") =>
      prisma.paymentMethodConfig.create({ data: { organizationId, locationId, name, bucket } });
    cashId = (await createMethod("Efectivo", "CASH")).id;
    cardId = (await createMethod("Tarjeta", "CARD")).id;

    mocks.ctx = {
      sessionId: "test",
      user: { id: userId, name: user.name, email: user.email, image: null },
      organization,
      memberRole: "owner",
      location,
      locations: [location],
      operator: null,
      isStaffSession: false,
      actorUserId: userId,
      tenantCtx: { organizationId, locationId, userId, role: "owner" },
    } as unknown as TenantSessionContext;
  });

  beforeEach(async () => {
    await prisma.posOrder.deleteMany({ where: { organizationId } });
    await prisma.posSession.deleteMany({ where: { organizationId } });
    sessionId = await openShift();
  });

  afterAll(async () => {
    if (organizationId) {
      await prisma.posOrder.deleteMany({ where: { organizationId } });
      await prisma.posSession.deleteMany({ where: { organizationId } });
      await prisma.organization.delete({ where: { id: organizationId } });
    }
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });

  async function openShift(): Promise<string> {
    const session = await prisma.posSession.create({
      data: {
        organizationId,
        locationId,
        terminalConfigId: terminalId,
        code: `S-${createId()}`,
        openedByUserId: userId,
        state: "OPENED",
      },
    });
    return session.id;
  }

  /** `daysAgo` keeps a draft from another day out of the shift's own drafts. */
  function createDraftOrder(orderSessionId: string | null, daysAgo = 0) {
    const id = createId();
    return prisma.posOrder.create({
      data: {
        id,
        organizationId,
        locationId,
        uuid: id,
        sessionId: orderSessionId,
        orderNumber: `T-${id}`,
        dailyFolio: 1,
        ticketCode: "T1",
        state: "DRAFT",
        subtotalExclCents: ORDER_CENTS,
        totalCents: ORDER_CENTS,
        createdAt: new Date(Date.now() - daysAgo * 86_400_000),
      },
    });
  }

  function createTable(name: string) {
    return prisma.restaurantTable.create({
      data: {
        organizationId,
        locationId,
        floorId,
        name,
        tableNumber: (tableNumber += 1),
        qrIdentifier: createId(),
      },
    });
  }

  const openOrdersOn = (tableIds: string[]) =>
    prisma.posOrder.count({ where: { tableId: { in: tableIds }, state: "DRAFT" } });

  describe("repeated payments", () => {
    function pay(orderId: string, amountCents: number, clientPaymentUuid: string) {
      return settleOrderAction({
        orderId,
        allowPartial: true,
        payments: [{ paymentMethodId: cashId, amountCents, tipCents: 0, clientPaymentUuid }],
      });
    }

    it("registers a partial payment once when it is sent several times", async () => {
      const order = await createDraftOrder(sessionId);
      const uuid = randomUUID();

      const together = await Promise.all([1, 2, 3].map(() => pay(order.id, 10_000, uuid)));
      const later = await pay(order.id, 10_000, uuid);

      expect([...together, later].map((r) => r.ok)).toEqual([true, true, true, true]);
      const after = await prisma.posOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: { payments: true },
      });
      expect(after.payments).toHaveLength(1);
      expect(after.paidCents).toBe(10_000);
      const shift = await prisma.posSession.findUniqueOrThrow({ where: { id: sessionId } });
      expect(shift.expectedCashCents).toBe(10_000);
    });

    it("answers a repeated final payment as settled", async () => {
      const order = await createDraftOrder(sessionId);
      const uuid = randomUUID();
      await pay(order.id, ORDER_CENTS, uuid);
      const again = await pay(order.id, ORDER_CENTS, uuid);
      expect(again.ok && again.data.settled).toBe(true);
    });

    it("keeps two equal payments from different guests", async () => {
      const order = await createDraftOrder(sessionId);
      await pay(order.id, 10_000, randomUUID());
      await pay(order.id, 10_000, randomUUID());
      const payments = await prisma.orderPayment.count({ where: { orderId: order.id } });
      expect(payments).toBe(2);
    });
  });

  describe("one open bill per table", () => {
    it("opens a table once from the counter and the waiters at the same time", async () => {
      for (let i = 0; i < 4; i += 1) {
        const table = await createTable("M");
        const results = await Promise.all([
          openOrCreateOrderAction({ serviceType: "DINE_IN", tableId: table.id, guestCount: 2 }),
          openWaiterTableAction({ tableId: table.id, guestCount: 2 }),
          openOrCreateOrderAction({ serviceType: "DINE_IN", tableId: table.id, guestCount: 2 }),
        ]);
        expect(results.filter((r) => !r.ok)).toEqual([]);
        expect(await openOrdersOn([table.id])).toBe(1);
      }
    });

    it("moves only one of two bills to the same free table", async () => {
      const table = await createTable("Destino");
      const orders = await Promise.all([createDraftOrder(sessionId), createDraftOrder(sessionId)]);
      const results = await Promise.all(
        orders.map((o) =>
          updateOrderContextAction({ orderId: o.id, serviceType: "DINE_IN", tableId: table.id }),
        ),
      );
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(await openOrdersOn([table.id])).toBe(1);
    });

    it("never leaves a bill on a table that was just joined to another", async () => {
      for (let i = 0; i < 6; i += 1) {
        const [child, parent] = await Promise.all([createTable("Hija"), createTable("Madre")]);
        await Promise.all([
          mergeTablesAction({ childTableId: child.id, parentTableId: parent.id }),
          openOrCreateOrderAction({ serviceType: "DINE_IN", tableId: child.id, guestCount: 2 }),
        ]);
        const joined = await prisma.restaurantTable.findUniqueOrThrow({ where: { id: child.id } });
        if (joined.parentTableId) expect(await openOrdersOn([child.id])).toBe(0);
      }
    });
  });

  describe("shift closing", () => {
    async function expectShiftToMatchItsPayments(id: string) {
      const shift = await prisma.posSession.findUniqueOrThrow({
        where: { id },
        include: { payments: true, cashMovements: true },
      });
      const paid = shift.payments
        .filter((p) => p.paymentMethodId === cashId)
        .reduce((sum, p) => sum + p.amountCents, 0);
      const moved = shift.cashMovements
        .filter((m) => m.type === "CASH_IN")
        .reduce((sum, m) => sum + m.amountCents, 0);
      expect(shift.expectedCashCents).toBe(paid + moved);
      return shift;
    }

    it("closes with every charge that landed in the shift", async () => {
      for (let i = 0; i < 6; i += 1) {
        await prisma.posSession.updateMany({
          where: { organizationId },
          data: { state: "CLOSED" },
        });
        const id = await openShift();
        const orders = await Promise.all(
          Array.from({ length: 4 }, () => createDraftOrder(null, 5)),
        );
        await Promise.all([
          ...orders.map((o) =>
            settleOrderAction({
              orderId: o.id,
              allowPartial: false,
              payments: [{ paymentMethodId: cashId, amountCents: ORDER_CENTS, tipCents: 0 }],
            }),
          ),
          registerCashMovementAction({
            sessionId: id,
            type: "CASH_IN",
            amountCents: 5_000,
            reason: "Cambio para la caja",
          }),
          closeCashSessionAction({ sessionId: id, closingCashCents: 0 } as Parameters<
            typeof closeCashSessionAction
          >[0]),
        ]);
        const shift = await expectShiftToMatchItsPayments(id);
        expect(shift.state).toBe("CLOSED");
      }
    });

    it("closes a shift once when two people close it", async () => {
      const close = () =>
        closeCashSessionAction({ sessionId, closingCashCents: 0 } as Parameters<
          typeof closeCashSessionAction
        >[0]);
      const results = await Promise.all([close(), close(), close()]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      const tickets = await prisma.auditLog.count({
        where: { organizationId, action: "pos_session.closed", entityId: sessionId },
      });
      expect(tickets).toBe(1);
    });

    it("refuses any charge once there is no open shift", async () => {
      const order = await createDraftOrder(sessionId);
      await prisma.posSession.update({ where: { id: sessionId }, data: { state: "CLOSED" } });
      const result = await settleOrderAction({
        orderId: order.id,
        allowPartial: false,
        payments: [{ paymentMethodId: cardId, amountCents: ORDER_CENTS, tipCents: 0 }],
      });
      // No open shift: the charge is rejected outright, not just kept out of the cut.
      expect(result.ok).toBe(false);
      expect(await prisma.orderPayment.count({ where: { orderId: order.id } })).toBe(0);
      const stillOpen = await prisma.posOrder.findUnique({
        where: { id: order.id },
        select: { state: true },
      });
      expect(stillOpen?.state).toBe("DRAFT");
    });
  });
});
