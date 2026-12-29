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
import { importMenuAction } from "../catalog-import";
import { importRecipesAction } from "../inventory-import";

const tag = createId().slice(0, 10);
let organizationId = "";
let userId = "";

function actAs(memberRole: "owner" | "waiter") {
  const locationId = mocks.ctx ? (mocks.ctx as { location: { id: string } }).location.id : "";
  mocks.ctx = {
    organization: { id: organizationId, name: tag },
    location: { id: locationId, name: tag, timezone: "America/Monterrey" },
    user: { id: userId, name: tag },
    actorUserId: userId,
    memberRole,
    operator: null,
    tenantCtx: { organizationId, locationId, userId, role: memberRole },
  };
}

beforeAll(async () => {
  organizationId = (
    await prisma.organization.create({ data: { name: tag, slug: `paste-${tag}` } })
  ).id;
  const location = await prisma.location.create({
    data: { organizationId, name: tag, slug: tag, isPrimary: true },
  });
  userId = (await prisma.user.create({ data: { name: tag, email: `paste-${tag}@test.local` } })).id;
  await prisma.tax.create({
    data: {
      organizationId,
      code: "IVA_16",
      name: "IVA 16%",
      receiptLabel: "IVA 16%",
      taxCategory: "IVA",
      rateBps: 1_600,
      satTaxCode: "002",
    },
  });
  mocks.ctx = { location: { id: location.id } };
  actAs("owner");
});

afterAll(async () => {
  await prisma.organization.delete({ where: { id: organizationId } });
  await prisma.user.delete({ where: { id: userId } });
});

const dish = (name: string, category: string | null = "Tacos") => ({
  name,
  priceCents: 8_500,
  category,
  description: null,
});

describe("pasting a menu and its recipes", () => {
  it("adds the dishes with their category and tax, and skips the ones already there", async () => {
    const first = await importMenuAction({ dishes: [dish("Pastor"), dish("Agua", "Bebidas")] });
    expect(first).toEqual({ ok: true, data: { created: 2, skipped: 0 } });
    const second = await importMenuAction({ dishes: [dish("PASTOR"), dish("Bistec", "tacos")] });
    expect(second).toEqual({ ok: true, data: { created: 1, skipped: 1 } });

    const items = await prisma.menuItem.findMany({
      where: { organizationId },
      include: { taxes: true, category: true },
    });
    expect(items).toHaveLength(3);
    expect(items.every((item) => item.taxes.length === 1 && item.category !== null)).toBe(true);
    expect(await prisma.menuCategory.count({ where: { organizationId } })).toBe(2);
  });

  it("writes the recipes, creates what is missing and says what it left out", async () => {
    const recipe = (name: string) => ({
      dish: name,
      lines: [
        { ingredient: "Carne de cerdo", qty: "120", unit: "g" as const },
        { ingredient: "Tortilla", qty: "3", unit: "pieza" as const },
      ],
    });
    const res = await importRecipesAction({ recipes: [recipe("pastor"), recipe("Mole")] });
    expect(res).toMatchObject({ ok: true, data: { created: 1, newIngredients: 2 } });
    expect(res.ok ? res.data.skipped : []).toEqual(["Mole: no está en tu menú"]);

    const again = await importRecipesAction({ recipes: [recipe("Pastor")] });
    expect(again).toMatchObject({ ok: true, data: { created: 0, newIngredients: 0 } });
    const pork = await prisma.inventoryItem.findFirstOrThrow({
      where: { organizationId, name: "Carne de cerdo" },
      include: { stockUom: true, recipeLines: true },
    });
    expect(pork.stockUom.symbol).toBe("kg");
    expect(pork.recipeLines).toHaveLength(1);
  });

  it("is only for who manages the menu", async () => {
    actAs("waiter");
    expect((await importMenuAction({ dishes: [dish("Otro")] })).ok).toBe(false);
    expect(
      (
        await importRecipesAction({
          recipes: [{ dish: "Agua", lines: [{ ingredient: "Jamaica", qty: "5", unit: "g" }] }],
        })
      ).ok,
    ).toBe(false);
    actAs("owner");
  });
});
