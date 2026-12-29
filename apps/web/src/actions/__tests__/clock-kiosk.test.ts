import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Integration tests: like packages/db, they need a migrated TEST_DATABASE_URL.
const mocks = vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";
  return { ctx: null as unknown };
});

vi.mock("@/lib/session", () => ({ requireTenantContext: async () => mocks.ctx }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ set: () => undefined, get: () => undefined, delete: () => undefined }),
}));

import { createId, prisma } from "@dolphin/db";
import { hashEmployeePin } from "@/lib/operator-pin";
import type { TenantSessionContext } from "@/lib/session";
import { clockInEmployeeAction, clockOutEmployeeAction, refreshKioskStateAction } from "../hr-kiosk";

const tag = createId().slice(0, 10);
const PIN = "4286";
const HOUR_MS = 60 * 60 * 1000;

describe("time clock", () => {
  let organizationId: string;
  let locationId: string;
  let userId: string;
  let employeeId: string;

  const punch = () => ({ employeeId, locationId, pin: PIN, notes: "" });
  const openEntry = (hoursAgo: number) => {
    const checkInAt = new Date(Date.now() - hoursAgo * HOUR_MS);
    return prisma.attendanceRecord.create({
      data: {
        organizationId,
        locationId,
        employeeId,
        checkInAt,
        workDate: new Date(`${checkInAt.toISOString().slice(0, 10)}T00:00:00.000Z`),
        state: "OPEN",
        inMode: "KIOSK_PIN",
      },
    });
  };

  beforeAll(async () => {
    const organization = await prisma.organization.create({
      data: { name: `Reloj ${tag}`, slug: `reloj-${tag}`, onboardingCompleted: true },
    });
    organizationId = organization.id;
    const location = await prisma.location.create({
      data: { organizationId, name: "Centro", slug: `reloj-${tag}`, isPrimary: true },
    });
    locationId = location.id;
    userId = (
      await prisma.user.create({ data: { name: "Dueña", email: `reloj-${tag}@test.local` } })
    ).id;
    employeeId = (
      await prisma.employee.create({
        data: {
          organizationId,
          locationId,
          fullName: "Mateo",
          posRole: "CASHIER",
          pinHash: await hashEmployeePin(PIN),
        },
      })
    ).id;
    mocks.ctx = {
      tenantCtx: { organizationId, locationId, userId },
      organization,
      location,
      locations: [location],
      user: { id: userId, name: "Dueña" },
      actorUserId: userId,
      memberRole: "owner",
      operator: null,
    } as unknown as TenantSessionContext;
  });

  beforeEach(() => prisma.attendanceRecord.deleteMany({ where: { organizationId } }));

  afterAll(async () => {
    await prisma.organization.delete({ where: { id: organizationId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("registers an entry and then an exit", async () => {
    expect((await clockInEmployeeAction(punch())).ok).toBe(true);
    expect((await clockInEmployeeAction(punch())).ok).toBe(false);
    await prisma.attendanceRecord.updateMany({
      where: { organizationId },
      data: { checkInAt: new Date(Date.now() - 5 * HOUR_MS) },
    });
    const exit = await clockOutEmployeeAction({ ...punch(), breakMinutes: 30 });
    expect(exit.ok && exit.data.workedMinutes).toBe(270);
  });

  it("does not turn a forgotten exit into a day of overtime", async () => {
    const forgotten = await openEntry(25);

    const board = await refreshKioskStateAction(locationId);
    const mateo = board.ok ? board.data.employees[0] : undefined;
    expect(mateo?.openAttendance).toBeNull();
    expect(mateo?.missedExitAtIso).toBe(forgotten.checkInAt.toISOString());

    expect((await clockOutEmployeeAction({ ...punch(), breakMinutes: 0 })).ok).toBe(false);
    expect((await clockInEmployeeAction(punch())).ok).toBe(true);

    const untouched = await prisma.attendanceRecord.findUniqueOrThrow({
      where: { id: forgotten.id },
    });
    expect(untouched.checkOutAt).toBeNull();
    expect(untouched.workedMinutes).toBe(0);
  });
});
