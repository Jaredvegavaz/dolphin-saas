import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Integration tests: like packages/db, they need a migrated TEST_DATABASE_URL.
const mocks = vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";
  process.env.BETTER_AUTH_SECRET ??= "0123456789abcdef0123456789abcdef";
  return {
    ctx: null as unknown,
    tasks: [] as (() => Promise<void>)[],
    send: vi.fn<(target: { endpoint: string }, payload: string) => Promise<unknown>>(),
  };
});

vi.mock("@/lib/session", () => ({ requireTenantContext: async () => mocks.ctx }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => void mocks.tasks.push(task),
}));
vi.mock("web-push", () => ({ sendNotification: mocks.send }));

import { createId, prisma } from "@dolphin/db";
import { kdsBumpReadyAction } from "../kds";
import {
  removeReadyAlertDeviceAction,
  saveReadyAlertDeviceAction,
  setReadyAlertAudienceAction,
} from "../ready-alerts";

const tag = createId().slice(0, 10);
const KEYS = {
  p256dh: Buffer.alloc(65, 4).toString("base64url"),
  auth: Buffer.alloc(16, 1).toString("base64url"),
};
const phoneOf = (person: string) => `https://fcm.googleapis.com/fcm/send/${tag}-${person}`;

let organizationId: string;
let branch: { organizationId: string; locationId: string };
let anaId: string;
let luisId: string;
let dishId: string;

function signIn(employeeId: string, posRole: "SUPERVISED" | "KITCHEN" | "MANAGER" = "SUPERVISED") {
  mocks.ctx = {
    organization: { id: organizationId },
    location: { id: branch.locationId },
    user: { id: `staff:${employeeId}`, name: "Prueba" },
    actorUserId: null,
    memberRole: "manager",
    operator: { employeeId, fullName: "Prueba", posRole, locationId: branch.locationId },
    tenantCtx: { ...branch, userId: `staff:${employeeId}`, role: "manager" },
  };
}

async function finishOrderOf(operatorEmployeeId: string | null) {
  const id = createId();
  await prisma.posOrder.create({
    data: {
      ...branch,
      id,
      uuid: id,
      orderNumber: `T-${id}`,
      dailyFolio: 7,
      ticketCode: "T7",
      serviceType: "TAKEOUT",
      operatorEmployeeId,
      kdsStatus: "IN_PREP",
      lines: {
        create: {
          organizationId,
          uuid: createId(),
          productNameSnapshot: "Taco",
          unitPriceCents: 5_000,
          subtotalExclCents: 8_621,
          subtotalInclCents: 10_000,
          taxCents: 1_379,
          taxSnapshotJson: [],
          menuItemId: dishId,
          qty: 2,
          kdsItemStatus: "IN_PREP",
        },
      },
    },
  });
  signIn(anaId, "MANAGER");
  const res = await kdsBumpReadyAction({ orderId: id });
  if (!res.ok) throw new Error(res.error);
  await runTasks();
  return id;
}

async function runTasks() {
  for (const task of mocks.tasks.splice(0)) await task();
}

const rang = () => mocks.send.mock.calls.map(([target]) => target.endpoint).sort();

beforeAll(async () => {
  const org = await prisma.organization.create({
    data: { name: `Avisos ${tag}`, slug: `avisos-${tag}` },
  });
  organizationId = org.id;
  const location = await prisma.location.create({
    data: { organizationId, name: "Centro", slug: `centro-${tag}` },
  });
  branch = { organizationId, locationId: location.id };
  const createWaiter = async (fullName: string) =>
    (await prisma.employee.create({ data: { ...branch, fullName, posRole: "SUPERVISED" } })).id;
  anaId = await createWaiter("Ana");
  luisId = await createWaiter("Luis");
  const category = await prisma.menuCategory.create({ data: { organizationId, name: "Tacos" } });
  const dish = await prisma.menuItem.create({
    data: { organizationId, categoryId: category.id, name: "Taco", basePriceCents: 5_000 },
  });
  dishId = dish.id;
  signIn(anaId);
});

beforeEach(async () => {
  mocks.tasks.length = 0;
  mocks.send.mockReset().mockResolvedValue({ statusCode: 201 });
  await prisma.location.update({
    where: { id: branch.locationId },
    data: { readyAlertAudience: "TABLE_WAITER" },
  });
  await prisma.readyAlertDevice.deleteMany({ where: { organizationId } });
  for (const [id, name] of [[anaId, "ana"], [luisId, "luis"]] as const) {
    signIn(id);
    const saved = await saveReadyAlertDeviceAction({ endpoint: phoneOf(name), ...KEYS });
    expect(saved).toEqual({ ok: true });
  }
});

afterAll(async () => {
  await prisma.organization.delete({ where: { id: organizationId } });
  await prisma.$disconnect();
});

describe("ready alerts", () => {
  it("rings on the phone of who took the order, once", async () => {
    const orderId = await finishOrderOf(anaId);
    expect(rang()).toEqual([phoneOf("ana")]);
    expect(JSON.parse(mocks.send.mock.calls[0]?.[1] ?? "{}")).toMatchObject({
      title: "Listo: Para llevar 7",
      body: "2 Taco",
    });

    mocks.send.mockClear();
    await kdsBumpReadyAction({ orderId });
    await runTasks();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("rings everybody when nobody took it, or when the owner prefers it", async () => {
    await finishOrderOf(null);
    expect(rang()).toEqual([phoneOf("ana"), phoneOf("luis")]);

    mocks.send.mockClear();
    expect(await setReadyAlertAudienceAction({ audience: "ALL_WAITERS" })).toEqual({ ok: true });
    await finishOrderOf(anaId);
    expect(rang()).toEqual([phoneOf("ana"), phoneOf("luis")]);

    mocks.send.mockClear();
    await setReadyAlertAudienceAction({ audience: "OFF" });
    await finishOrderOf(anaId);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("leaves alone who is not working today and who no longer works here", async () => {
    await prisma.readyAlertDevice.updateMany({
      where: { employeeId: anaId },
      data: { lastSeenAt: new Date(Date.now() - 13 * 60 * 60_000) },
    });
    await finishOrderOf(anaId);
    expect(rang()).toEqual([phoneOf("luis")]);

    mocks.send.mockClear();
    await prisma.employee.update({ where: { id: luisId }, data: { isActive: false } });
    await finishOrderOf(anaId);
    expect(mocks.send).not.toHaveBeenCalled();
    await prisma.employee.update({ where: { id: luisId }, data: { isActive: true } });
  });

  it("forgets a phone that removed Dolphin, and keeps one that only failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await setReadyAlertAudienceAction({ audience: "ALL_WAITERS" });
    mocks.send.mockImplementation(async ({ endpoint }) => {
      throw Object.assign(new Error("push"), { statusCode: endpoint.endsWith("ana") ? 410 : 500 });
    });
    await finishOrderOf(anaId);
    const left = await prisma.readyAlertDevice.findMany({ where: { organizationId } });
    expect(left.map((device) => device.employeeId)).toEqual([luisId]);
  });

  it("follows whoever signs in on the phone, and stops when they leave", async () => {
    signIn(luisId);
    await saveReadyAlertDeviceAction({ endpoint: phoneOf("ana"), ...KEYS });
    await finishOrderOf(luisId);
    expect(rang()).toEqual([phoneOf("ana"), phoneOf("luis")]);

    mocks.send.mockClear();
    await removeReadyAlertDeviceAction({ endpoint: phoneOf("ana") });
    await finishOrderOf(luisId);
    expect(rang()).toEqual([phoneOf("luis")]);
  });

  it("does not connect the phone of someone who does not take orders", async () => {
    signIn(anaId, "KITCHEN");
    expect((await saveReadyAlertDeviceAction({ endpoint: phoneOf("x"), ...KEYS })).ok).toBe(false);
  });
});
