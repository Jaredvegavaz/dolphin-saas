import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Integration tests: like packages/db, they need a migrated TEST_DATABASE_URL.
const mocks = vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";
  process.env.PLATFORM_ADMIN_EMAILS = "Admin@Test.local";
  return { sessionEmail: null as string | null, headers: new Headers() };
});

vi.mock("@/lib/session", () => ({
  getServerSession: async () =>
    mocks.sessionEmail ? { user: { email: mocks.sessionEmail } } : null,
  getOnboardingStatusForUser: async () => ({ hasCompletedOrg: false }),
}));
vi.mock("@/lib/staff-session-cookies", () => ({ clearStaffSessionCookie: async () => undefined }));
vi.mock("@/lib/operator-pin", () => ({ clearOperatorCookie: async () => undefined }));
vi.mock("@/lib/demo-auth", () => ({ ensureDemoUserCredential: async () => undefined }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({
  headers: async () => mocks.headers,
  cookies: async () => ({ set: () => undefined, get: () => undefined }),
}));

import { createId, prisma } from "@dolphin/db";
import { LOGIN_LIMIT, resetAttemptLimits } from "@/lib/attempt-limit";
import { auth } from "@/lib/auth";
import { registerWithEmailAction, signInWithEmailAction } from "../auth";
import { submitFounderApplicationAction } from "../founders";
import { inviteFounderAction, setFounderStatusAction } from "../founders-admin";

const tag = createId().slice(0, 10);
const PASSWORD = "una-clave-larga";
let counter = 0;
const newEmail = () => `reg-${tag}-${(counter += 1)}@test.local`;

function register(email: string, invitationCode: string) {
  return registerWithEmailAction({
    fullName: "Ana García",
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    invitationCode,
    acceptsTerms: true,
  });
}

async function inviteAsAdmin(email: string): Promise<string> {
  mocks.sessionEmail = "admin@test.local";
  const result = await inviteFounderAction({ email });
  mocks.sessionEmail = null;
  if (!result.ok) throw new Error(result.error);
  return result.code;
}

const accountExists = async (email: string) =>
  (await prisma.user.count({ where: { email } })) === 1;

function application(email: string, restaurantName = "Tacos Ana") {
  return {
    restaurantName,
    contactName: "Ana García",
    phone: "+52 55 1234 5678",
    email,
    city: "Puebla",
    branchCount: 1,
    acceptsTerms: true as const,
  };
}

describe("registration by invitation", () => {
  beforeEach(() => {
    resetAttemptLimits();
    mocks.sessionEmail = null;
  });

  afterAll(async () => {
    const where = { email: { startsWith: `reg-${tag}` } };
    await prisma.user.deleteMany({ where });
    await prisma.registrationInvitation.deleteMany({ where });
    await prisma.founderApplication.deleteMany({ where });
    await prisma.$disconnect();
  });

  it("creates one account per code, even with two requests at once", async () => {
    const email = newEmail();
    const code = await inviteAsAdmin(email);
    const typed = ` ${code.replace("-", " ").toLowerCase()} `;
    const results = await Promise.all([register(email, typed), register(email, typed)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await accountExists(email)).toBe(true);
    expect((await register(email, code)).ok).toBe(false);
  });

  it("refuses an invented, foreign, expired or replaced code", async () => {
    const [email, stranger] = [newEmail(), newEmail()];
    const replaced = await inviteAsAdmin(email);
    const code = await inviteAsAdmin(email);
    expect((await register(email, "AAAAA-AAAAA")).ok).toBe(false);
    expect((await register(email, replaced)).ok).toBe(false);
    expect((await register(stranger, code)).ok).toBe(false);
    await prisma.registrationInvitation.updateMany({
      where: { email },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    expect((await register(email, code)).ok).toBe(false);
    expect(await accountExists(email)).toBe(false);
    expect(await accountExists(stranger)).toBe(false);
  });

  it("gives the code back when the account cannot be created", async () => {
    const email = newEmail();
    const code = await inviteAsAdmin(email);
    const existing = await prisma.user.create({ data: { name: "Ana", email } });
    expect((await register(email, code)).ok).toBe(false);
    await prisma.user.delete({ where: { id: existing.id } });
    expect((await register(email, code)).ok).toBe(true);
  });

  it.each(["sign-up/email", "sign-in/email", "organization/create"])(
    "has no direct route %s that skips the checks",
    async (path) => {
      const email = newEmail();
      const response = await auth.handler(
        new Request(`http://localhost:3000/api/auth/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify({ name: "Ana", email, password: PASSWORD, slug: email }),
        }),
      );
      expect(response.status).toBe(404);
      expect(await accountExists(email)).toBe(false);
    },
  );

  it("only lets the people who run Dolphin create codes or change applications", async () => {
    const email = newEmail();
    await submitFounderApplicationAction(application(email));
    const { id } = await prisma.founderApplication.findUniqueOrThrow({ where: { email } });
    for (const sessionEmail of [null, "otro@test.local"]) {
      mocks.sessionEmail = sessionEmail;
      expect((await inviteFounderAction({ email })).ok).toBe(false);
      expect((await setFounderStatusAction({ applicationId: id, status: "DECLINED" })).ok).toBe(false);
    }
    expect(await prisma.registrationInvitation.count({ where: { email } })).toBe(0);
    await inviteAsAdmin(email);
    const after = await prisma.founderApplication.findUniqueOrThrow({ where: { email } });
    expect(after.status).toBe("INVITED");
  });

  it("keeps the first application of an address and answers the same", async () => {
    const email = newEmail();
    expect(await submitFounderApplicationAction(application(email))).toEqual({ ok: true });
    expect(await submitFounderApplicationAction(application(email, "Otro nombre"))).toEqual({
      ok: true,
    });
    const saved = await prisma.founderApplication.findUniqueOrThrow({ where: { email } });
    expect(saved).toMatchObject({ restaurantName: "Tacos Ana", phone: "5512345678" });
  });

  it("stops guessing a password, also with many requests at once", async () => {
    const email = newEmail();
    await register(email, await inviteAsAdmin(email));
    const guesses = await Promise.all(
      Array.from({ length: LOGIN_LIMIT.max + 5 }, () =>
        signInWithEmailAction({ email, password: "clave-equivocada" }),
      ),
    );
    const blocked = guesses.filter((r) => !r.ok && r.error.startsWith("Demasiados intentos"));
    expect(blocked).toHaveLength(5);
    expect((await signInWithEmailAction({ email, password: PASSWORD })).ok).toBe(false);
  });
});
