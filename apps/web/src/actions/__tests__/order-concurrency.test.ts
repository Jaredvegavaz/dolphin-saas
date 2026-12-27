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
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": randomUUID() }),
}));

import { createId, prisma, withTenantTransaction } from "@dolphin/db";
import { ingestDeliveryWebhookOrder } from "@/app/api/webhooks/delivery/order-builder";
import type { TenantSessionContext } from "@/lib/session";
import { deliveryWebhookPayloadSchema } from "@/schemas/crm";
import { settleOrderAction } from "../pos-checkout";
import { updateOrderLineAction } from "../pos-order-items";
import { openOrCreateOrderAction } from "../pos-orders";
import { createRefundOrderAction } from "../pos-refunds";
import { createStorefrontOrderAction } from "../storefront-public-actions";

const PRICE_CENTS = 10_000;
const tag = createId().slice(0, 10);

describe("concurrent order operations", () => {
  let organizationId: string;
  let locationId: string;
  let userId: string;
  let menuItemId: string;
  let sessionId: string;
  let cashId: string;
  let cardId: string;

  beforeAll(async () => {
    const organization = await prisma.organization.create({
      data: { name: `Race ${tag}`, slug: `race-${tag}`, onboardingCompleted: true },
    });
    organizationId = organization.id;
    const location = await prisma.location.create({
      data: { organizationId, name: "Centro", slug: `centro-${tag}`, isPrimary: true },
    });
    locationId = location.id;
    const user = await prisma.user.create({
      data: { name: "Dueña", email: `race-${tag}@test.local` },
    });
    userId = user.id;
    const item = await prisma.menuItem.create({
      data: { organizationId, name: `Taco ${tag}`, sku: `T-${tag}`, basePriceCents: PRICE_CENTS },
    });
    menuItemId = item.id;
    const terminal = await prisma.posTerminalConfig.create({
      data: { organizationId, locationId, name: "Caja 1" },
    });
    const session = await prisma.posSession.create({
      data: {
        organizationId,
        locationId,
        terminalConfigId: terminal.id,
        code: `S-${tag}`,
        openedByUserId: userId,
        state: "OPENED",
      },
    });
    sessionId = session.id;
    const [cash, card] = await Promise.all([
      prisma.paymentMethodConfig.create({
        data: { organizationId, locationId, name: "Efectivo", bucket: "CASH" },
      }),
      prisma.paymentMethodConfig.create({
        data: { organizationId, locationId, name: "Tarjeta", bucket: "CARD" },
      }),
    ]);
    cashId = cash.id;
    cardId = card.id;
    await prisma.storefrontConfig.create({
      data: { organizationId, locationId, slug: `race-${tag}` },
    });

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

  afterAll(async () => {
    // Orders and payments use RESTRICT on some catalog rows, so they go first.
    if (organizationId) {
      await prisma.posOrder.deleteMany({ where: { organizationId } });
      await prisma.posSession.deleteMany({ where: { organizationId } });
      await prisma.organization.delete({ where: { id: organizationId } });
    }
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });

  async function createDraftOrder(qty: number) {
    const totalCents = PRICE_CENTS * qty;
    const id = createId();
    return prisma.posOrder.create({
      data: {
        id,
        organizationId,
        locationId,
        uuid: id,
        sessionId,
        orderNumber: `T-${id}`,
        dailyFolio: 1,
        ticketCode: "T1",
        state: "DRAFT",
        subtotalExclCents: totalCents,
        totalCents,
        lines: {
          create: {
            organizationId,
            uuid: createId(),
            menuItemId,
            productNameSnapshot: "Taco",
            qty,
            unitPriceCents: PRICE_CENTS,
            subtotalExclCents: totalCents,
            taxCents: 0,
            subtotalInclCents: totalCents,
            taxSnapshotJson: [],
          },
        },
      },
      include: { lines: true },
    });
  }

  function settle(orderId: string, amountCents: number, paymentMethodId = cardId) {
    return settleOrderAction({
      orderId,
      payments: [{ paymentMethodId, amountCents, tipCents: 0 }],
      allowPartial: false,
    });
  }

  it("charges an order once when two terminals settle it at the same time", async () => {
    const order = await createDraftOrder(2);
    const before = await prisma.posSession.findUniqueOrThrow({ where: { id: sessionId } });

    const results = await Promise.all(
      Array.from({ length: 4 }, () => settle(order.id, order.totalCents, cashId)),
    );

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const payments = await prisma.orderPayment.findMany({ where: { orderId: order.id } });
    expect(payments.map((p) => p.amountCents)).toEqual([order.totalCents]);
    const after = await prisma.posSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(after.expectedCashCents - before.expectedCashCents).toBe(order.totalCents);
  });

  it("prints the ticket where the account was charged, and only there", async () => {
    const createTicketPrinter = (name: string) =>
      prisma.kitchenPrinter.create({ data: { organizationId, locationId, name, useType: "RECEIPT", driverType: "BROWSER" } });
    const front = await createTicketPrinter("Caja 1");
    const back = await createTicketPrinter("Caja 2");
    const charge = async (device?: { printerIds: string[]; printsReceipts: boolean }) => {
      const order = await createDraftOrder(1);
      const input = {
        orderId: order.id,
        payments: [
          { paymentMethodId: cardId, amountCents: order.totalCents, tipCents: 0, clientPaymentUuid: randomUUID() },
        ],
        allowPartial: false,
        ...(device ? { device: { ...device, deviceId: "web-test" } } : {}),
      };
      const result = await settleOrderAction(input);
      const jobs = await prisma.printJob.findMany({
        where: { orderId: order.id },
        select: { printerId: true, status: true, claimedByDevice: true },
      });
      return { input, result, jobs };
    };

    const second = await charge({ printerIds: [back.id], printsReceipts: true });
    expect(second.result).toMatchObject({ ok: true, data: { receiptRoute: "OWN_PRINTER" } });
    expect(second.jobs).toEqual([{ printerId: back.id, status: "PENDING", claimedByDevice: null }]);

    const phone = await charge({ printerIds: [], printsReceipts: true });
    expect(phone.result).toMatchObject({ ok: true, data: { receiptRoute: "THIS_DEVICE" } });
    expect(phone.jobs).toEqual([{ printerId: null, status: "PRINTED", claimedByDevice: "web-test" }]);

    // Charging again after losing the answer brings the ticket back without a second job.
    const again = await settleOrderAction(phone.input);
    expect(again).toMatchObject({ ok: true, data: { settled: true, receiptRoute: "THIS_DEVICE" } });
    expect(again.ok && again.data.receiptText).toContain("Taco");
    expect(await prisma.printJob.count({ where: { orderId: phone.input.orderId } })).toBe(1);

    const other = await charge();
    expect(other.result).toMatchObject({ ok: true, data: { receiptRoute: "BRANCH_PRINTER" } });
    expect(other.jobs).toEqual([{ printerId: front.id, status: "PENDING", claimedByDevice: null }]);
  });

  it("never changes an order's total while it is being settled", async () => {
    for (let i = 0; i < 5; i += 1) {
      const order = await createDraftOrder(1);
      await Promise.all([
        settle(order.id, order.totalCents),
        updateOrderLineAction({ orderId: order.id, lineId: order.lines[0]!.id, qty: 3 }),
      ]);
      const after = await prisma.posOrder.findUniqueOrThrow({ where: { id: order.id } });
      if (after.state === "PAID") {
        expect(after.totalCents).toBe(after.paidCents);
      } else {
        expect(after.paidCents).toBe(0);
      }
    }
  });

  it("refunds a line once when two refunds are issued at the same time", async () => {
    const order = await createDraftOrder(2);
    expect((await settle(order.id, order.totalCents)).ok).toBe(true);

    const refund = () =>
      createRefundOrderAction({
        originalOrderId: order.id,
        paymentMethodId: cardId,
        reason: "Prueba",
        lines: [{ originalLineId: order.lines[0]!.id, qty: 2 }],
      });
    const results = await Promise.all([refund(), refund(), refund()]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const refunds = await prisma.posOrder.findMany({ where: { refundedOrderId: order.id } });
    expect(refunds.map((r) => r.totalCents)).toEqual([-order.totalCents]);
  });

  it("assigns consecutive folios to simultaneous orders from every channel", async () => {
    await prisma.posOrder.deleteMany({ where: { organizationId } });

    const results = await Promise.all(
      Array.from({ length: 7 }, (_, i) => [
        openOrCreateOrderAction({ serviceType: "TAKEOUT", guestCount: 1 }),
        createStorefrontOrderAction({
          slug: `race-${tag}`,
          clientOrderUuid: randomUUID(),
          serviceType: "TAKEOUT",
          customerName: "Cliente",
          customerPhone: "5512345678",
          items: [{ clientLineUuid: randomUUID(), menuItemId, qty: 1 }],
        } as Parameters<typeof createStorefrontOrderAction>[0]),
        withTenantTransaction({ organizationId, locationId }, (tx) =>
          ingestDeliveryWebhookOrder(
            tx,
            {
              organizationId,
              locationId,
              organizationName: "Race",
              locationSlug: `centro-${tag}`,
              locationTimezone: "America/Mexico_City",
            },
            deliveryWebhookPayloadSchema.parse({
              platform: "UBER",
              externalOrderId: `${tag}-${i}`,
              customerName: "Cliente",
              items: [{ skuOrName: `T-${tag}`, qty: 1, unitPriceCents: PRICE_CENTS }],
              isPrepaid: false,
            }),
          ),
        ),
      ]).flat(),
    );

    expect(results.filter((r) => !r.ok)).toEqual([]);
    const orders = await prisma.posOrder.findMany({
      where: { organizationId },
      select: { dailyFolio: true },
    });
    const folios = orders.map((o) => o.dailyFolio).sort((a, b) => a - b);
    expect(folios).toEqual(Array.from({ length: 21 }, (_, i) => i + 1));
  });
});
