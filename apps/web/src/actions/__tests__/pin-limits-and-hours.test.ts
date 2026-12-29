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

import { createId, prisma, withTenantTransaction } from "@dolphin/db";
import { PIN_LIMIT, resetAttemptLimits } from "@/lib/attempt-limit";
import { hashEmployeePin } from "@/lib/operator-pin";
import type { TenantSessionContext } from "@/lib/session";
import { closeCashSessionAction } from "../cash";
import { switchOperatorByPinAction } from "../operator";
import {
  prepareSelfOrderCartLines,
  resolveBranchTaxAndPricelist,
} from "../storefront-pricing-helpers";

const tag = createId().slice(0, 10);
const RIGHT_PIN = "482913";
const WRONG_PIN = "111111";

describe("PIN limits and selling hours", () => {
  let organizationId: string;
  let locationId: string;
  let userId: string;
  let shiftId: string;
  let itemId: string;

  beforeAll(async () => {
    const organization = await prisma.organization.create({
      data: { name: `Pin ${tag}`, slug: `pin-${tag}`, onboardingCompleted: true },
    });
    organizationId = organization.id;
    const location = await prisma.location.create({
      data: { organizationId, name: "Centro", slug: `centro-${tag}`, isPrimary: true },
    });
    locationId = location.id;
    const user = await prisma.user.create({
      data: { name: "Cajera", email: `pin-${tag}@test.local` },
    });
    userId = user.id;
    await prisma.employee.create({
      data: {
        organizationId,
        locationId,
        fullName: "Gerente",
        posRole: "MANAGER",
        pinHash: await hashEmployeePin(RIGHT_PIN),
      },
    });
    const terminal = await prisma.posTerminalConfig.create({
      data: { organizationId, locationId, name: "Caja", maxClosingDiffCents: 100 },
    });
    shiftId = (
      await prisma.posSession.create({
        data: {
          organizationId,
          locationId,
          terminalConfigId: terminal.id,
          code: `S-${tag}`,
          openedByUserId: userId,
          state: "OPENED",
        },
      })
    ).id;
    const category = await prisma.menuCategory.create({
      data: { organizationId, name: "Desayunos", availableFromHour: 7, availableUntilHour: 12.5 },
    });
    itemId = (
      await prisma.menuItem.create({
        data: {
          organizationId,
          categoryId: category.id,
          name: "Chilaquiles",
          basePriceCents: 9_000,
          availableInSelfOrder: true,
        },
      })
    ).id;
    mocks.ctx = {
      sessionId: "test",
      user: { id: userId, name: user.name, email: user.email, image: null },
      organization,
      memberRole: "cashier",
      location,
      locations: [location],
      operator: null,
      isStaffSession: false,
      actorUserId: userId,
      tenantCtx: { organizationId, locationId, userId, role: "cashier" },
    } as unknown as TenantSessionContext;
  });

  beforeEach(() => resetAttemptLimits());

  afterAll(async () => {
    await prisma.posSession.deleteMany({ where: { organizationId } });
    await prisma.organization.delete({ where: { id: organizationId } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("stops guessing the PIN of another person, even if the right one comes next", async () => {
    const guesses = await Promise.all(
      Array.from({ length: PIN_LIMIT.max }, () => switchOperatorByPinAction({ pin: WRONG_PIN })),
    );
    expect(guesses.every((r) => !r.ok && r.error.startsWith("PIN incorrecto"))).toBe(true);
    expect(await switchOperatorByPinAction({ pin: RIGHT_PIN })).toMatchObject({
      ok: false,
      error: expect.stringContaining("Demasiados intentos"),
    });
    resetAttemptLimits();
    expect(await switchOperatorByPinAction({ pin: RIGHT_PIN })).toMatchObject({ ok: true });
  });

  it("stops guessing the manager's PIN when closing with a difference", async () => {
    const close = (managerPin: string) =>
      closeCashSessionAction({ sessionId: shiftId, closingCashCents: 500_000, managerPin });
    for (let i = 0; i < PIN_LIMIT.max; i += 1) {
      expect(await close(WRONG_PIN)).toMatchObject({
        ok: false,
        error: expect.stringContaining("PIN de gerente incorrecto"),
      });
    }
    expect(await close(RIGHT_PIN)).toMatchObject({
      ok: false,
      error: expect.stringContaining("Demasiados intentos"),
    });
    const shift = await prisma.posSession.findUniqueOrThrow({ where: { id: shiftId } });
    expect(shift.state).toBe("OPENED");
  });

  it.each([
    ["2026-12-25T13:30:00-06:00", false],
    ["2026-12-25T09:00:00-06:00", true],
  ])("at %s an online or QR breakfast is accepted: %s", async (isoNow, accepted) => {
    const scope = {
      organizationId,
      locationId,
      organizationName: "Pin",
      locationSlug: `centro-${tag}`,
      timezone: "America/Mexico_City",
      taxZone: "GENERAL_16" as const,
    };
    const result = await withTenantTransaction({ organizationId, locationId }, async (tx) =>
      prepareSelfOrderCartLines(
        tx,
        scope,
        [{ clientLineUuid: "l1", menuItemId: itemId, qty: 1, selectedModifiers: [], comboSelections: [] }] as never,
        await resolveBranchTaxAndPricelist(tx, scope),
        new Date(isoNow),
      ),
    );
    expect(result.ok).toBe(accepted);
    if (!result.ok) {
      expect(result.error).toBe('"Desayunos" se vende de 07:00 a 12:30; ahorita no está disponible');
    }
  });
});
