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

import { createId, getTenantDb, prisma } from "@dolphin/db";
import { setUpNewBranch } from "@/lib/branch-setup";
import { getDayMoneyEvents } from "@/lib/day-money-events";
import { hashEmployeePin } from "@/lib/operator-pin";
import { applyOrderDiscountAction } from "../order-discount";
import { recordOfflineSaleAction } from "../pos-offline-sale";
import { changePaymentMethodAction } from "../pos-payment-method";
import { voidOrderAccountAction, voidOrderLineAction } from "../order-void";
import { settleOrderAction } from "../pos-checkout";
import { sendKitchenDeltaAction } from "../pos-kitchen";
import { addOrderItemAction, updateOrderLineAction } from "../pos-order-items";

const MANAGER_PIN = "4821";
const tag = createId().slice(0, 10);
let branch: { organizationId: string; locationId: string };
let ownerCtx: Record<string, unknown>;
let cashierCtx: Record<string, unknown>;
let tacoId: string;
let ingredientId: string;

async function openOrder({ qty = 2, send = true } = {}) {
  const id = createId();
  await prisma.posOrder.create({
    data: {
      ...branch,
      id,
      uuid: id,
      orderNumber: `A-${id}`,
      dailyFolio: 1,
      ticketCode: "A1",
      state: "DRAFT",
      source: "POS",
    },
  });
  const added = await addOrderItemAction({
    orderId: id,
    menuItemId: tacoId,
    qty,
    selectedModifiers: [],
    comboSelections: [],
  });
  if (!added.ok) throw new Error(added.error);
  if (send) {
    const sent = await sendKitchenDeltaAction({ orderId: id });
    if (!sent.ok) throw new Error(sent.error);
  }
  return { orderId: id, lineId: added.data.order.lines[0]!.id };
}

const adjustmentsOf = (orderId: string) =>
  prisma.orderAdjustment.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });

beforeAll(async () => {
  const user = await prisma.user.create({
    data: { id: createId(), name: "Ana", email: `ajustes-${tag}@test.mx` },
  });
  const organization = await prisma.organization.create({
    data: { name: "Ajustes", slug: `ajustes-${tag}`, onboardingCompleted: true },
  });
  const organizationId = organization.id;
  const location = await prisma.location.create({
    data: { organizationId, name: "Centro", slug: `centro-${tag}`, postalCode: "64000" },
  });
  branch = { organizationId, locationId: location.id };
  ownerCtx = {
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
  cashierCtx = {
    ...ownerCtx,
    memberRole: "cashier",
    tenantCtx: { ...branch, userId: user.id, role: "cashier" },
  };
  mocks.ctx = ownerCtx;

  await prisma.$transaction((tx) => setUpNewBranch(tx, { ...branch, taxZone: "GENERAL_16" }));
  await prisma.employee.create({
    data: {
      ...branch,
      fullName: "Gabi Gerente",
      posRole: "MANAGER",
      pinHash: await hashEmployeePin(MANAGER_PIN),
    },
  });
  const category = await prisma.menuCategory.create({ data: { organizationId, name: "Tacos" } });
  const taco = await prisma.menuItem.create({
    data: { organizationId, categoryId: category.id, name: "Taco", basePriceCents: 10_000 },
  });
  tacoId = taco.id;
  await prisma.storageZone.create({ data: { ...branch, name: "Bodega", usage: "INTERNAL" } });
  const uom = await prisma.unitOfMeasure.create({
    data: { organizationId, name: "Pieza", symbol: "pz", dimension: "UNIT" },
  });
  const ingredient = await prisma.inventoryItem.create({
    data: {
      organizationId,
      name: "Tortilla",
      categoryName: "Abarrotes",
      stockUomId: uom.id,
      purchaseUomId: uom.id,
    },
  });
  ingredientId = ingredient.id;
  await prisma.recipe.create({
    data: {
      organizationId,
      menuItemId: tacoId,
      name: "Taco",
      outputUomId: uom.id,
      lines: {
        create: { organizationId, componentItemId: ingredientId, netQty: 3, uomId: uom.id },
      },
    },
  });
  await prisma.posSession.create({
    data: {
      ...branch,
      terminalConfigId: (await prisma.posTerminalConfig.findFirstOrThrow({ where: branch })).id,
      code: `T-${tag}`,
      openedByUserId: user.id,
      state: "OPENED",
    },
  });
});

afterAll(async () => {
  await prisma.organization.delete({ where: { id: branch.organizationId } });
  await prisma.$disconnect();
});

describe("cancelling dishes", () => {
  it("never takes off silently what the kitchen already has", async () => {
    const { orderId, lineId } = await openOrder();
    const res = await updateOrderLineAction({ orderId, lineId, qty: 0 });
    expect(res.ok).toBe(false);
  });

  it("needs a reason and a manager, tells the kitchen, wastes the food and leaves a record", async () => {
    mocks.ctx = cashierCtx;
    const { orderId, lineId } = await openOrder();
    const input = { orderId, lineId, keepQty: 0, wasCooked: true };
    expect(await voidOrderLineAction(input)).toMatchObject({ error: "Escribe por qué se cancela" });
    const reason = "Salió mal";
    expect((await voidOrderLineAction({ ...input, reason })).ok).toBe(false);
    expect((await voidOrderLineAction({ ...input, reason, managerPin: "0000" })).ok).toBe(false);

    const res = await voidOrderLineAction({ ...input, reason, managerPin: MANAGER_PIN });
    expect(res).toMatchObject({ ok: true, data: { order: { totalCents: 0 } } });

    const [record] = await adjustmentsOf(orderId);
    expect(record).toMatchObject({
      kind: "DISH_VOID",
      amountCents: 20_000,
      wasCooked: true,
      reason,
      description: "2× Taco",
    });
    expect(record!.approvedByEmployeeId).not.toBeNull();
    const prep = await prisma.prepLine.aggregate({
      where: { orderLineId: lineId },
      _sum: { deltaQty: true },
    });
    expect(Number(prep._sum.deltaQty)).toBe(0);
    const waste = await prisma.stockMove.findFirst({ where: { originId: orderId, kind: "WASTE" } });
    expect(waste).toMatchObject({ itemId: ingredientId });
    expect(Number(waste!.doneQty)).toBe(6);
    mocks.ctx = ownerCtx;
  });

  it("lets anybody take off what the kitchen has not seen", async () => {
    mocks.ctx = cashierCtx;
    const { orderId, lineId } = await openOrder({ send: false });
    expect((await voidOrderLineAction({ orderId, lineId })).ok).toBe(true);
    expect(await adjustmentsOf(orderId)).toHaveLength(0);
    mocks.ctx = ownerCtx;
  });

  it("lets the owner cancel a whole bill, but not one with a payment", async () => {
    const free = await openOrder();
    const reason = "Se fueron";
    expect((await voidOrderAccountAction({ orderId: free.orderId, reason })).ok).toBe(true);
    expect(await adjustmentsOf(free.orderId)).toMatchObject([
      { kind: "ACCOUNT_VOID", amountCents: 20_000, reason },
    ]);

    const paid = await openOrder();
    const cash = await prisma.paymentMethodConfig.findFirstOrThrow({
      where: { ...branch, bucket: "CASH" },
    });
    const half = await settleOrderAction({
      orderId: paid.orderId,
      allowPartial: true,
      payments: [{ paymentMethodId: cash.id, amountCents: 10_000, tipCents: 0 }],
    });
    expect(half.ok).toBe(true);
    expect((await voidOrderAccountAction({ orderId: paid.orderId, reason })).ok).toBe(false);
    const line = { orderId: paid.orderId, lineId: paid.lineId, reason };
    expect((await voidOrderLineAction({ ...line, keepQty: 0 })).ok).toBe(false);
    expect((await voidOrderLineAction({ ...line, keepQty: 1 })).ok).toBe(true);
  });
});

describe("discounts", () => {
  it("lets a cashier give a small one alone and asks for a manager above the limit", async () => {
    mocks.ctx = cashierCtx;
    const { orderId, lineId } = await openOrder();
    const input = { orderId, lineId, reason: "Promoción" };
    expect((await applyOrderDiscountAction({ ...input, discountBps: 1_000 })).ok).toBe(true);
    expect((await applyOrderDiscountAction({ ...input, discountBps: 9_900 })).ok).toBe(false);
    expect(
      (await applyOrderDiscountAction({ ...input, discountBps: 9_900, managerPin: MANAGER_PIN })).ok,
    ).toBe(true);
    expect(await adjustmentsOf(orderId)).toMatchObject([
      { kind: "DISCOUNT", discountBps: 1_000, amountCents: 2_000, approvedByEmployeeId: null },
      { kind: "DISCOUNT", discountBps: 9_900, amountCents: 17_800 },
    ]);
    mocks.ctx = ownerCtx;
  });

  it("closes a courtesy without money", async () => {
    const { orderId } = await openOrder();
    const input = { orderId, lineId: null, discountBps: 10_000, reason: "Cortesía" };
    expect((await applyOrderDiscountAction(input)).ok).toBe(true);
    const res = await settleOrderAction({ orderId, allowPartial: false, payments: [] });
    expect(res).toMatchObject({ ok: true, data: { settled: true } });
    expect(await prisma.orderPayment.count({ where: { orderId } })).toBe(0);
  });

  it("does not close for free a bill that costs something", async () => {
    const { orderId } = await openOrder();
    expect((await settleOrderAction({ orderId, allowPartial: false, payments: [] })).ok).toBe(false);
  });
});

it("tells the owner every event of the day with its reason", async () => {
  const hour = 60 * 60 * 1000;
  const range = { start: new Date(Date.now() - hour), end: new Date(Date.now() + hour) };
  const day = await getDayMoneyEvents(
    getTenantDb(ownerCtx.tenantCtx as Parameters<typeof getTenantDb>[0]),
    branch.locationId,
    range,
  );
  expect(day.voidedDishes).toEqual({ count: 2, totalCents: 30_000 });
  expect(day.events.some((event) => event.detail.includes("Autorizó Gabi Gerente"))).toBe(true);
});

describe("charges saved while there was no internet", () => {
  const payWith = async (amountCents: number) => {
    const method = await prisma.paymentMethodConfig.findFirstOrThrow({
      where: { ...branch, bucket: "CASH" },
    });
    return [{ paymentMethodId: method.id, amountCents, tipCents: 0, clientPaymentUuid: createId() }];
  };
  const newSale = async (billCents: number) => ({
    id: createId(),
    locationId: branch.locationId,
    orderId: null,
    title: "Para llevar",
    personName: "Ana",
    takenAtIso: new Date().toISOString(),
    billCents,
    items: [
      {
        menuItemId: tacoId,
        qty: 2,
        selectedModifiers: [],
        comboSelections: [],
        clientUuid: createId(),
      },
    ],
    payments: await payWith(billCents),
  });

  it("registers a new sale once, however many times it is sent", async () => {
    mocks.ctx = ownerCtx;
    const sale = await newSale(20_000);
    expect(await recordOfflineSaleAction(sale)).toMatchObject({ ok: true });
    expect(await recordOfflineSaleAction(sale)).toMatchObject({ ok: true });
    const orders = await prisma.posOrder.findMany({
      where: { uuid: sale.id },
      include: { payments: true, lines: true },
    });
    expect(orders).toMatchObject([{ state: "PAID", totalCents: 20_000 }]);
    expect(orders[0]!.payments).toHaveLength(1);
    expect(orders[0]!.lines).toHaveLength(1);
  });

  it("leaves the account open for review when the price changed meanwhile", async () => {
    const sale = await newSale(18_000);
    const res = await recordOfflineSaleAction(sale);
    expect(res.ok ? "" : res.error).toContain("Cambió un precio");
    const order = await prisma.posOrder.findUniqueOrThrow({
      where: { uuid: sale.id },
      include: { payments: true },
    });
    expect(order).toMatchObject({ state: "DRAFT", payments: [] });
    const written = await prisma.auditLog.findFirst({
      where: { entityId: order.id, action: "order.offline_sale_needs_review" },
    });
    expect(written).not.toBeNull();
  });

  it("keeps the rest of an account that grew on another device", async () => {
    const { orderId } = await openOrder({ qty: 3 });
    const sale = { ...(await newSale(20_000)), orderId, items: [] };
    expect(await recordOfflineSaleAction(sale)).toMatchObject({ ok: true });
    const order = await prisma.posOrder.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true },
    });
    expect(order.state).toBe("DRAFT");
    expect(order.payments).toHaveLength(1);
  });
});

describe("a charge with the wrong way of paying", () => {
  it("is corrected with a manager, moves the expected cash and stays in writing", async () => {
    mocks.ctx = ownerCtx;
    const { orderId } = await openOrder();
    const methods = await prisma.paymentMethodConfig.findMany({ where: branch });
    const cash = methods.find((method) => method.bucket === "CASH")!;
    const card = methods.find((method) => method.bucket === "CARD")!;
    const paid = await settleOrderAction({
      orderId,
      allowPartial: false,
      payments: [{ paymentMethodId: cash.id, amountCents: 20_000, tipCents: 0 }],
    });
    expect(paid.ok).toBe(true);
    const payment = await prisma.orderPayment.findFirstOrThrow({ where: { orderId } });
    const readCash = async () =>
      (await prisma.posSession.findUniqueOrThrow({ where: { id: payment.sessionId! } }))
        .expectedCashCents;
    const before = await readCash();

    mocks.ctx = cashierCtx;
    const input = {
      paymentId: payment.id,
      paymentMethodId: card.id,
      reason: "Se marcó la forma equivocada",
    };
    expect((await changePaymentMethodAction(input)).ok).toBe(false);
    const res = await changePaymentMethodAction({ ...input, managerPin: MANAGER_PIN });
    expect(res).toMatchObject({ ok: true });
    expect(before - (await readCash())).toBe(20_000);
    expect(await adjustmentsOf(orderId)).toMatchObject([
      { kind: "PAYMENT_METHOD", amountCents: 20_000 },
    ]);
  });

  it("cannot be touched once the register was closed", async () => {
    mocks.ctx = ownerCtx;
    const payment = await prisma.orderPayment.findFirstOrThrow({
      where: { ...branch, paymentMethod: { bucket: "CASH" } },
    });
    const card = await prisma.paymentMethodConfig.findFirstOrThrow({
      where: { ...branch, bucket: "CARD" },
    });
    const close = (state: "CLOSED" | "OPENED") =>
      prisma.posSession.update({ where: { id: payment.sessionId! }, data: { state } });
    await close("CLOSED");
    const res = await changePaymentMethodAction({
      paymentId: payment.id,
      paymentMethodId: card.id,
      reason: "Se marcó la forma equivocada",
    });
    await close("OPENED");
    expect(res.ok ? "" : res.error).toContain("ya se cerró");
  });
});
