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
  resolveRequiredActorUserId: async () => (mocks.ctx as { actorUserId: string }).actorUserId,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/server", () => ({ after: () => undefined }));

import { createId, prisma, type EmployeePosRole } from "@dolphin/db";
import type { TenantSessionContext } from "@/lib/session";
import { forceCheckoutAttendanceAction } from "../hr-attendance";
import { kdsBumpReadyAction } from "../kds";
import { kdsAssignDishAction } from "../kds-assign";
import { kdsTakeDishesAction } from "../kds-take";
import { setLineupKitchenAction } from "../lineup";
import { sendKitchenDeltaAction } from "../pos-kitchen";

const tag = createId().slice(0, 10);
const people = { ana: "", luis: "", beto: "" };
const shifts = { ana: "", luis: "" };
type Name = keyof typeof people;
let organizationId: string;
let branch: { organizationId: string; locationId: string };
let baseCtx: TenantSessionContext;
let stationId: string;
let tacoId: string;

function signIn(name: Name, posRole: EmployeePosRole) {
  mocks.ctx = {
    ...baseCtx,
    operator: { employeeId: people[name], fullName: name, posRole, badgeCode: null },
  };
}

/** An order with one line per quantity, not sent yet. */
async function openOrder(...quantities: number[]): Promise<string> {
  const id = createId();
  await prisma.posOrder.create({
    data: {
      ...branch,
      id,
      uuid: id,
      orderNumber: `R-${id}`,
      dailyFolio: 1,
      ticketCode: "R1",
      state: "DRAFT",
      lines: {
        create: quantities.map((qty) => ({
          organizationId,
          uuid: createId(),
          menuItemId: tacoId,
          productNameSnapshot: "Taco",
          qty,
          unitPriceCents: 5_000,
          subtotalExclCents: 5_000 * qty,
          taxCents: 0,
          subtotalInclCents: 5_000 * qty,
          taxSnapshotJson: [],
          modifiersSnapshotJson: [],
        })),
      },
    },
  });
  return id;
}

async function send(orderId: string) {
  mocks.ctx = baseCtx;
  const sent = await sendKitchenDeltaAction({ orderId });
  if (!sent.ok) throw new Error(sent.error);
}

async function holders(orderId: string): Promise<(Name | null)[]> {
  const lines = await prisma.posOrderLine.findMany({
    where: { orderId },
    orderBy: { createdAt: "asc" },
  });
  const names = Object.keys(people) as Name[];
  return lines.map((l) => names.find((name) => people[name] === l.takenByEmployeeId) ?? null);
}

const lineIdsOf = async (orderId: string) =>
  (await prisma.posOrderLine.findMany({ where: { orderId } })).map((line) => line.id);

beforeAll(async () => {
  const organization = await prisma.organization.create({
    data: { name: `Reparto ${tag}`, slug: `reparto-${tag}`, onboardingCompleted: true },
  });
  organizationId = organization.id;
  const location = await prisma.location.create({
    data: { organizationId, name: "Centro", slug: `centro-${tag}`, isPrimary: true },
  });
  branch = { organizationId, locationId: location.id };
  const user = await prisma.user.create({
    data: { name: "Dueña", email: `reparto-${tag}@test.local` },
  });
  await prisma.member.create({ data: { organizationId, userId: user.id, role: "owner" } });
  const category = await prisma.menuCategory.create({ data: { organizationId, name: "Tacos" } });
  const taco = await prisma.menuItem.create({
    data: { organizationId, categoryId: category.id, name: "Taco", basePriceCents: 5_000 },
  });
  tacoId = taco.id;
  const station = await prisma.kitchenStation.create({
    data: { ...branch, name: "Caliente", workMode: "AUTO_ASSIGN" },
  });
  stationId = station.id;
  for (const name of Object.keys(people) as Name[]) {
    const posRole = name === "beto" ? "MANAGER" : "KITCHEN";
    people[name] = (
      await prisma.employee.create({ data: { ...branch, fullName: name, posRole } })
    ).id;
  }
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

beforeEach(async () => {
  await prisma.posOrder.deleteMany({ where: { organizationId } });
  await prisma.attendanceRecord.deleteMany({ where: { organizationId } });
  await prisma.shiftAssignment.deleteMany({ where: { organizationId } });
  const now = Date.now();
  for (const name of ["ana", "luis"] as const) {
    const shift = await prisma.shiftAssignment.create({
      data: {
        ...branch,
        employeeId: people[name],
        kitchenStationId: stationId,
        shiftDate: new Date(new Date().toISOString().slice(0, 10)),
        startsAt: new Date(now - 3_600_000),
        endsAt: new Date(now + 3 * 3_600_000),
      },
    });
    shifts[name] = shift.id;
  }
});

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: organizationId } });
  await prisma.$disconnect();
});

describe("Dolphin shares out the dishes", () => {
  it("keeps a table with one cook, gives the next one to the other and credits each", async () => {
    const first = await openOrder(1, 1);
    await send(first);
    const [cook, same] = await holders(first);
    expect(cook).not.toBeNull();
    expect(same).toBe(cook);
    const second = await openOrder(1);
    await send(second);
    const [other] = await holders(second);
    expect(new Set([cook, other])).toEqual(new Set(["ana", "luis"]));

    const assigned = await prisma.dishEvent.findMany({
      where: { orderLine: { orderId: second }, type: "ASSIGNED" },
    });
    expect(assigned).toMatchObject([
      { employeeId: people[other!], recordedByEmployeeId: null, recordedByUserId: null, qty: 1 },
    ]);
    signIn(other!, "KITCHEN");
    expect(await kdsBumpReadyAction({ orderId: first })).toMatchObject({ ok: false });
    expect((await kdsBumpReadyAction({ orderId: second })).ok).toBe(true);
    const ready = await prisma.dishEvent.findMany({
      where: { orderLine: { orderId: second }, type: "READY" },
    });
    expect(ready).toMatchObject([{ employeeId: people[other!], workMode: "AUTO_ASSIGN" }]);
  });

  it("does not give both orders to the same cook when they arrive at once", async () => {
    for (let round = 0; round < 4; round += 1) {
      await prisma.posOrder.deleteMany({ where: { organizationId } });
      const orders = [await openOrder(1), await openOrder(1)];
      await Promise.all(orders.map(send));
      const names = await Promise.all(orders.map(holders));
      expect(new Set(names.flat())).toEqual(new Set(["ana", "luis"]));
    }
  });

  it("leaves the dish free when nobody is on duty", async () => {
    await prisma.shiftAssignment.deleteMany({ where: { organizationId } });
    const orderId = await openOrder(1);
    await send(orderId);
    expect(await holders(orderId)).toEqual([null]);
    signIn("ana", "KITCHEN");
    const lineIds = await lineIdsOf(orderId);
    expect((await kdsTakeDishesAction({ orderId, lineIds, intent: "TAKE" })).ok).toBe(true);
    expect(await holders(orderId)).toEqual(["ana"]);
  });

  it("hands over the pending dishes of whoever clocks out", async () => {
    const records = [];
    for (const name of ["ana", "luis"] as const) {
      records.push(
        await prisma.attendanceRecord.create({
          data: {
            ...branch,
            employeeId: people[name],
            shiftAssignmentId: shifts[name],
            workDate: new Date(new Date().toISOString().slice(0, 10)),
            checkInAt: new Date(Date.now() - 1_800_000),
          },
        }),
      );
    }
    const orders = [await openOrder(1), await openOrder(1)];
    for (const orderId of orders) await send(orderId);
    mocks.ctx = baseCtx;
    const out = await forceCheckoutAttendanceAction({
      attendanceId: records[0]!.id,
      breakMinutes: 0,
    });
    expect(out.ok).toBe(true);
    expect((await Promise.all(orders.map(holders))).flat()).toEqual(["luis", "luis"]);
  });

  it("hands them over when the manager takes the cook out of that kitchen", async () => {
    const orders = [await openOrder(1), await openOrder(1)];
    for (const orderId of orders) await send(orderId);
    mocks.ctx = baseCtx;
    const moved = await setLineupKitchenAction({ assignmentId: shifts.luis, kitchenStationId: null });
    expect(moved.ok).toBe(true);
    expect((await Promise.all(orders.map(holders))).flat()).toEqual(["ana", "ana"]);
  });

  it("gives a dish to someone else when its cook lets it go", async () => {
    const orderId = await openOrder(1);
    await send(orderId);
    const [cook] = await holders(orderId);
    signIn(cook!, "KITCHEN");
    const lineIds = await lineIdsOf(orderId);
    await kdsTakeDishesAction({ orderId, lineIds, intent: "RELEASE" });
    expect(await holders(orderId)).toEqual([cook === "ana" ? "luis" : "ana"]);
  });

  it("lets only a manager choose the cook", async () => {
    const orderId = await openOrder(1);
    await send(orderId);
    const [lineId] = await lineIdsOf(orderId);
    const give = (employeeId: string) =>
      kdsAssignDishAction({ orderId, lineId: lineId!, employeeId });
    signIn("luis", "KITCHEN");
    expect((await give(people.beto)).ok).toBe(false);
    signIn("beto", "MANAGER");
    expect((await give("nobody")).ok).toBe(false);
    expect((await give(people.beto)).ok).toBe(true);
    expect(await holders(orderId)).toEqual(["beto"]);
    const last = await prisma.dishEvent.findFirst({
      where: { orderLine: { orderId }, type: "ASSIGNED" },
      orderBy: { createdAt: "desc" },
    });
    expect(last).toMatchObject({ employeeId: people.beto, recordedByEmployeeId: people.beto });
  });
});
