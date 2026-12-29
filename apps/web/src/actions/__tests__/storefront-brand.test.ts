import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Integration tests: like packages/db, they need a migrated TEST_DATABASE_URL.
const mocks = vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";
  return { ctx: null as unknown };
});

vi.mock("@/lib/session", () => ({ requireTenantContext: async () => mocks.ctx }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { createId, prisma } from "@dolphin/db";
import type { TenantSessionContext } from "@/lib/session";
import type { StorefrontBrandInput } from "@/schemas/storefront";
import { uploadImageAction } from "../images";
import {
  changeStorefrontSlugAction,
  checkStorefrontSlugAction,
  updateStorefrontBrandAction,
} from "../storefront-brand-actions";
import { resolvePublicStorefrontTarget } from "../storefront-public-queries";

const tag = createId().slice(0, 10);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const BRAND: StorefrontBrandInput = {
  displayName: "Mariscos",
  tagline: null,
  announcement: "Hoy 2x1",
  hoursText: null,
  brandColor: "marino",
  logoUrl: null,
  coverUrl: null,
  instagram: "@mariscos",
  facebook: null,
  whatsapp: null,
  prepTimeMinutesDefault: 30,
};

async function createRestaurant(name: string): Promise<TenantSessionContext> {
  const organization = await prisma.organization.create({
    data: { name, slug: `${name}-${tag}`, onboardingCompleted: true },
  });
  const location = await prisma.location.create({
    data: { organizationId: organization.id, name: "Centro", slug: "centro", isPrimary: true },
  });
  const user = await prisma.user.create({ data: { name, email: `${name}-${tag}@test.local` } });
  return {
    organization,
    location,
    memberRole: "owner",
    operator: null,
    actorUserId: user.id,
    tenantCtx: {
      organizationId: organization.id,
      locationId: location.id,
      userId: user.id,
      role: "owner",
    },
  } as unknown as TenantSessionContext;
}

function photo(bytes: Uint8Array<ArrayBuffer>): FormData {
  const formData = new FormData();
  formData.set("file", new Blob([bytes]));
  return formData;
}

describe("a restaurant's own page", () => {
  let mine: TenantSessionContext;
  let other: TenantSessionContext;

  beforeAll(async () => {
    [mine, other] = await Promise.all([createRestaurant("uno"), createRestaurant("dos")]);
    mocks.ctx = mine;
  });

  afterAll(async () => {
    const all = [mine, other].filter(Boolean);
    await prisma.organization.deleteMany({ where: { id: { in: all.map((c) => c.organization.id) } } });
    await prisma.user.deleteMany({ where: { email: { in: ["uno", "dos"].map((name) => `${name}-${tag}@test.local`) } } });
    await prisma.$disconnect();
  });

  it("keeps old links working and never gives them to another restaurant", async () => {
    const first = `primero-${tag}`;
    const second = `segundo-${tag}`;
    expect((await changeStorefrontSlugAction(first)).ok).toBe(true);
    expect((await changeStorefrontSlugAction(second)).ok).toBe(true);

    for (const slug of [first, second]) {
      const target = await resolvePublicStorefrontTarget(slug);
      expect(target?.header.slug).toBe(second);
      expect(target?.header.organizationName).toBe("uno");
    }

    mocks.ctx = other;
    for (const slug of [first, second]) {
      expect(await checkStorefrontSlugAction(slug)).toEqual({ ok: true, data: { available: false } });
      expect((await changeStorefrontSlugAction(slug)).ok).toBe(false);
    }

    // The restaurant can go back to a link it had.
    mocks.ctx = mine;
    expect(await checkStorefrontSlugAction(first)).toEqual({ ok: true, data: { available: true } });
    expect((await changeStorefrontSlugAction(first)).ok).toBe(true);
    expect((await resolvePublicStorefrontTarget(second))?.header.slug).toBe(first);
  });

  it("shows the name, colour and photos the owner chose, and only their own photos", async () => {
    const uploaded = await uploadImageAction(photo(PNG));
    if (!uploaded.ok) throw new Error(uploaded.error);
    const logoUrl = uploaded.data.url;

    const saved = await updateStorefrontBrandAction({ ...BRAND, logoUrl });
    if (!saved.ok) throw new Error(saved.error);
    const page = await resolvePublicStorefrontTarget(saved.data.storefront.slug);
    expect(page?.header).toMatchObject({
      organizationName: "Mariscos",
      brandColor: "marino",
      announcement: "Hoy 2x1",
      instagram: "mariscos",
      logoUrl,
      prepTimeMinutesDefault: 30,
    });

    mocks.ctx = other;
    expect((await updateStorefrontBrandAction({ ...BRAND, logoUrl })).ok).toBe(false);
    mocks.ctx = mine;
  });

  it("only accepts photos, and only from people who can change the menu", async () => {
    const page = new TextEncoder().encode("<svg onload='alert(1)'/>");
    expect((await uploadImageAction(photo(page))).ok).toBe(false);

    mocks.ctx = { ...mine, memberRole: "waiter" };
    expect((await uploadImageAction(photo(PNG))).ok).toBe(false);
    expect((await changeStorefrontSlugAction(`mesero-${tag}`)).ok).toBe(false);
    expect((await updateStorefrontBrandAction(BRAND)).ok).toBe(false);
    mocks.ctx = mine;
  });
});
