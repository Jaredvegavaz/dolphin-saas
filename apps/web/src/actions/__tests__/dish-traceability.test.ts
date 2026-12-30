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

import { createId, prisma, type EmployeePosRole } from "@dolphin/db";
import type { TenantSessionContext } from "@/lib/session";
import { kdsBumpReadyAction, kdsUpdateItemProgressAction } from "../kds";
import { kdsRecallOrderAction } from "../kds-dispatch";
import { kdsTakeDishesAction } from "../kds-take";
import { sendKitchenDeltaAction } from "../pos-kitchen";
import { addOrderItemAction, updateOrderLineAction } from "../pos-order-items";
import { voidOrderLineAction } from "../order-void";
import { fetchOrderDetailAction } from "../pos-refunds";
import { claimReadyOrderAction } from "../waiter-service-actions";

const tag = createId().slice(0, 10);
const organizationIds: string[] = [];
let organizationId: string;
let branch: { organizationId: string; locationId: string };
let baseCtx: TenantSessionContext;
let hotId: string;
let tacoId: string;
let saladId: string;
let strangerId: string;
const people: Record<"ana" | "luis" | "beto", string> = { ana: "", luis: "", beto: "" };

function signIn(name: keyof typeof people, posRole: EmployeePosRole) {
  mocks.ctx = {
    ...baseCtx,
    operator: { employeeId: people[name], fullName: name, posRole, badgeCode: null },
  };
}

async function openOrder(): Promise<string> {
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
      operatorEmployeeId: people.ana,
    },
  });
  return id;
}

async function order(orderId: string, menuItemId: string, qty: number) {
  signIn("ana", "MANAGER");
  const added = await addOrderItemAction({
    orderId,
    menuItemId,
    qty,
    selectedModifiers: [],
    comboSelections: [],
  });
  if (!added.ok) throw new Error(added.error);
}

async function send(orderId: string) {
  signIn("ana", "MANAGER");
  const sent = await sendKitchenDeltaAction({ orderId });
  if (!sent.ok) throw new Error(sent.error);
}

function events(orderId: string, type?: "SENT" | "READY" | "DELIVERED" | "REOPENED" | "CANCELLED") {
  return prisma.dishEvent.findMany({
    where: { orderLine: { orderId }, ...(type ? { type } : {}) },
    orderBy: { createdAt: "asc" },
    select: {
      type: true,
      qty: true,
      employeeId: true,
      recordedByEmployeeId: true,
      stationName: true,
      workMode: true,
      orderLine: { select: { menuItemId: true } },
    },
  });
}

beforeAll(async () => {
  const organization = await prisma.organization.create({
    data: { name: `Traza ${tag}`, slug: `traza-${tag}`, onboardingCompleted: true },
  });
  organizationId = organization.id;
  organizationIds.push(organizationId);
  const location = await prisma.location.create({
    data: { organizationId, name: "Centro", slug: `centro-${tag}`, isPrimary: true },
  });
  branch = { organizationId, locationId: location.id };
  const user = await prisma.user.create({
    data: { name: "Dueña", email: `traza-${tag}@test.local` },
  });
  await prisma.member.create({ data: { organizationId, userId: user.id, role: "owner" } });
  await prisma.posTerminalConfig.create({ data: { ...branch, name: "Caja" } });
  const hotCategory = await prisma.menuCategory.create({ data: { organizationId, name: "Tacos" } });
  const coldCategory = await prisma.menuCategory.create({
    data: { organizationId, name: "Ensaladas" },
  });
  const taco = await prisma.menuItem.create({
    data: {
      organizationId,
      categoryId: hotCategory.id,
      name: "Taco",
      basePriceCents: 5_000,
      costCents: 1_800,
    },
  });
  const salad = await prisma.menuItem.create({
    data: { organizationId, categoryId: coldCategory.id, name: "Ensalada", basePriceCents: 9_000 },
  });
  [tacoId, saladId] = [taco.id, salad.id];
  const hot = await prisma.kitchenStation.create({
    data: { ...branch, name: "Caliente", workMode: "TEAM_NAMED" },
  });
  const cold = await prisma.kitchenStation.create({ data: { ...branch, name: "Fría" } });
  hotId = hot.id;
  await prisma.kitchenStationRoute.createMany({
    data: [
      { ...branch, stationId: hot.id, categoryId: hotCategory.id },
      { ...branch, stationId: cold.id, categoryId: coldCategory.id },
    ],
  });
  for (const name of ["ana", "luis", "beto"] as const) {
    const employee = await prisma.employee.create({
      data: { ...branch, fullName: name, posRole: name === "luis" ? "KITCHEN" : "MANAGER" },
    });
    people[name] = employee.id;
  }

  const other = await prisma.organization.create({
    data: { name: `Otro ${tag}`, slug: `otro-${tag}` },
  });
  organizationIds.push(other.id);
  const otherLocation = await prisma.location.create({
    data: { organizationId: other.id, name: "Otra", slug: `otra-${tag}` },
  });
  const stranger = await prisma.employee.create({
    data: { organizationId: other.id, locationId: otherLocation.id, fullName: "Ajeno" },
  });
  strangerId = stranger.id;

  baseCtx = {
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
});

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
  await prisma.$disconnect();
});

describe("dish traceability", () => {
  it("keeps who sent, cooked and carried each dish, and its cost", async () => {
    const orderId = await openOrder();
    await order(orderId, tacoId, 2);
    await order(orderId, saladId, 1);
    await send(orderId);

    // Selling keeps the cost of the day even if it changes later.
    await prisma.menuItem.update({ where: { id: tacoId }, data: { costCents: 2_500 } });
    const lines = await prisma.posOrderLine.findMany({ where: { orderId } });
    const taco = lines.find((line) => line.menuItemId === tacoId)!;
    expect(taco.unitCostCents).toBe(1_800);
    expect(lines.find((line) => line.menuItemId === saladId)?.unitCostCents).toBeNull();

    const sent = await events(orderId, "SENT");
    expect(sent.map((event) => [event.employeeId, event.stationName]).sort()).toEqual(
      [[people.ana, "Caliente"], [people.ana, "Fría"]].sort(),
    );

    signIn("luis", "KITCHEN");
    const one = await kdsUpdateItemProgressAction({
      orderId,
      orderLineId: taco.id,
      targetCompletedQty: 1,
      stationId: hotId,
      cookId: people.beto,
    });
    expect(one.ok).toBe(true);
    const rest = await kdsBumpReadyAction({ orderId, cookId: people.luis });
    expect(rest.ok).toBe(true);

    const ready = await events(orderId, "READY");
    const tacos = ready.filter((event) => event.orderLine.menuItemId === tacoId);
    expect(tacos.map((event) => [event.employeeId, event.qty])).toEqual([
      [people.beto, 1],
      [people.luis, 1],
    ]);
    // The cold kitchen works as a team, so the tapped name does not apply to its dishes.
    const salads = ready.filter((event) => event.orderLine.menuItemId === saladId);
    expect(salads).toMatchObject([
      { employeeId: null, recordedByEmployeeId: people.luis, workMode: "TEAM", qty: 1 },
    ]);

    signIn("beto", "MANAGER");
    expect((await claimReadyOrderAction({ orderId })).ok).toBe(true);
    const delivered = await events(orderId, "DELIVERED");
    expect(delivered.every((event) => event.employeeId === people.beto)).toBe(true);

    const detail = await fetchOrderDetailAction(orderId);
    if (!detail.ok) throw new Error(detail.error);
    const titles = detail.data.timeline.map((step) => step.title);
    expect(titles.slice(0, 3)).toEqual([
      "ana abrió la cuenta",
      "ana mandó el pedido a cocina",
      "beto terminó",
    ]);
    // Finished with one tap, so between these two there is no order.
    expect(titles.slice(3, 5).sort()).toEqual(["Quedó listo en Fría", "luis terminó"]);
    expect(titles.slice(5)).toEqual(["beto llevó los platillos"]);
    expect(JSON.stringify(detail.data)).not.toContain("unitCostCents");
  });

  it("counts only the new units of a second round", async () => {
    const orderId = await openOrder();
    const round = async (menuItemId: string) => {
      await order(orderId, menuItemId, 1);
      await send(orderId);
      signIn("luis", "KITCHEN");
      await kdsBumpReadyAction({ orderId });
      signIn("beto", "MANAGER");
      const claimed = await claimReadyOrderAction({ orderId });
      expect(claimed.ok).toBe(true);
    };
    await round(tacoId);
    await round(saladId);
    expect(await events(orderId, "DELIVERED")).toHaveLength(2);

    const line = await prisma.posOrderLine.findFirstOrThrow({
      where: { orderId, menuItemId: tacoId },
    });
    signIn("ana", "MANAGER");
    await updateOrderLineAction({ orderId, lineId: line.id, qty: 3 });
    await send(orderId);
    signIn("luis", "KITCHEN");
    await kdsBumpReadyAction({ orderId, cookId: people.luis });
    signIn("beto", "MANAGER");
    await claimReadyOrderAction({ orderId });

    const qtys = async (type: "SENT" | "READY" | "DELIVERED") =>
      (await events(orderId, type))
        .filter((event) => event.orderLine.menuItemId === tacoId)
        .map((event) => event.qty);
    expect(await qtys("SENT")).toEqual([1, 2]);
    expect(await qtys("READY")).toEqual([1, 2]);
    expect(await qtys("DELIVERED")).toEqual([1, 2]);
  });

  it("does not deliver a dish that was never sent to the kitchen", async () => {
    const orderId = await openOrder();
    await order(orderId, tacoId, 1);
    await send(orderId);
    signIn("luis", "KITCHEN");
    await kdsBumpReadyAction({ orderId });
    await order(orderId, saladId, 1);
    signIn("beto", "MANAGER");
    expect((await claimReadyOrderAction({ orderId })).ok).toBe(true);

    const salad = await prisma.posOrderLine.findFirstOrThrow({
      where: { orderId, menuItemId: saladId },
    });
    expect(salad.kdsItemStatus).toBe("PENDING");
    expect(await events(orderId, "DELIVERED")).toHaveLength(1);
  });

  it("records returns to preparation and cancellations", async () => {
    const orderId = await openOrder();
    await order(orderId, tacoId, 2);
    await send(orderId);
    signIn("luis", "KITCHEN");
    await kdsBumpReadyAction({ orderId });
    expect((await kdsRecallOrderAction({ orderId })).ok).toBe(true);
    expect(await events(orderId, "REOPENED")).toMatchObject([{ qty: 2, employeeId: null }]);

    const line = await prisma.posOrderLine.findFirstOrThrow({ where: { orderId } });
    signIn("ana", "MANAGER");
    const lowered = await updateOrderLineAction({ orderId, lineId: line.id, qty: 1 });
    expect(lowered.ok).toBe(false);
    const voided = await voidOrderLineAction({
      orderId,
      lineId: line.id,
      keepQty: 1,
      reason: "Error al capturar",
    });
    expect(voided).toMatchObject({ ok: true });
    expect(await events(orderId, "CANCELLED")).toMatchObject([{ qty: 1, employeeId: people.ana }]);
  });

  it("ignores a cook from another restaurant", async () => {
    const orderId = await openOrder();
    await order(orderId, tacoId, 1);
    await send(orderId);
    signIn("luis", "KITCHEN");
    const res = await kdsBumpReadyAction({ orderId, cookId: strangerId });
    expect(res.ok).toBe(true);
    expect(await events(orderId, "READY")).toMatchObject([{ employeeId: null }]);
  });

  it("credits each dish to the cook who took it", async () => {
    await prisma.kitchenStation.update({ where: { id: hotId }, data: { workMode: "SELF_ASSIGN" } });
    const orderId = await openOrder();
    await order(orderId, tacoId, 2);
    await order(orderId, tacoId, 1);
    await send(orderId);
    const [first] = await prisma.posOrderLine.findMany({
      where: { orderId },
      orderBy: { createdAt: "asc" },
    });
    const take = (lineId: string, intent: "TAKE" | "TAKE_OVER" | "RELEASE") =>
      kdsTakeDishesAction({ orderId, lineIds: [lineId], intent });

    mocks.ctx = baseCtx;
    expect(await take(first!.id, "TAKE")).toMatchObject({ ok: false, error: "Entra con tu PIN para tomar platillos" });

    signIn("luis", "KITCHEN");
    expect((await take(first!.id, "TAKE")).ok).toBe(true);

    signIn("beto", "MANAGER");
    expect(await take(first!.id, "TAKE")).toMatchObject({ ok: false, error: "luis ya lo tomó" });
    expect(
      await kdsUpdateItemProgressAction({ orderId, orderLineId: first!.id, targetCompletedQty: 2 }),
    ).toMatchObject({ ok: false, error: "Lo tiene luis. Pásatelo primero." });
    // Finishing the whole order leaves what somebody else has.
    const mine = await kdsBumpReadyAction({ orderId });
    expect(mine.ok && mine.data.ticket.kdsStatus).toBe("IN_PREP");
    expect(await events(orderId, "READY")).toMatchObject([{ employeeId: people.beto, qty: 1 }]);

    // Luis left: Beto continues with the dish and gets the credit.
    expect((await take(first!.id, "TAKE_OVER")).ok).toBe(true);
    const rest = await kdsBumpReadyAction({ orderId });
    expect(rest.ok && rest.data.ticket.kdsStatus).toBe("READY");
    expect(await events(orderId, "READY")).toMatchObject([
      { employeeId: people.beto, qty: 1 },
      { employeeId: people.beto, qty: 2, workMode: "SELF_ASSIGN" },
    ]);
  });

  it("gives a dish back so another cook can take it", async () => {
    const orderId = await openOrder();
    await order(orderId, tacoId, 1);
    await send(orderId);
    const line = await prisma.posOrderLine.findFirstOrThrow({ where: { orderId } });
    const take = (intent: "TAKE" | "RELEASE") =>
      kdsTakeDishesAction({ orderId, lineIds: [line.id], intent });
    signIn("luis", "KITCHEN");
    await take("TAKE");
    signIn("beto", "MANAGER");
    // Only its cook can give it back.
    await take("RELEASE");
    expect((await take("TAKE")).ok).toBe(false);
    signIn("luis", "KITCHEN");
    await take("RELEASE");
    signIn("beto", "MANAGER");
    expect((await take("TAKE")).ok).toBe(true);
  });
});
