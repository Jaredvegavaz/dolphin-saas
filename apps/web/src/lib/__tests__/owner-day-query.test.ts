import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Integration tests: like packages/db, they need a migrated TEST_DATABASE_URL.
vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";
});

import { createId, prisma } from "@dolphin/db";
import { loadOwnerDayReport } from "../owner-day-query";
import type { TenantSessionContext } from "../session";

const tag = createId().slice(0, 10);
const organizationIds: string[] = [];
let ctx: TenantSessionContext;
let mexicoId: string;
let tijuanaId: string;
let itemIds: { taco: string; water: string; combo: string };

async function createRestaurant(name: string) {
  const organization = await prisma.organization.create({
    data: { name, slug: `${name}-${tag}`, onboardingCompleted: true },
  });
  organizationIds.push(organization.id);
  const branch = (label: string, timezone: string) =>
    prisma.location.create({
      data: {
        organizationId: organization.id,
        name: label,
        slug: `${label}-${tag}`,
        timezone,
      },
    });
  return { organization, branch };
}

interface Sale {
  organizationId: string;
  locationId: string;
  paidAt: string;
  totalCents: number;
  tipCents?: number;
  subtotalExclCents: number;
  isRefund?: boolean;
  state?: "PAID" | "DRAFT" | "CANCELLED";
}

async function sell(sale: Sale) {
  const id = createId();
  await prisma.posOrder.create({
    data: {
      state: "PAID",
      ...sale,
      id,
      uuid: id,
      orderNumber: id,
      dailyFolio: 1,
      ticketCode: "D1",
      paidAt: new Date(sale.paidAt),
    },
  });
  return id;
}

function addLine(orderId: string, menuItemId: string, name: string, qty: number, parent?: string) {
  return prisma.posOrderLine.create({
    data: {
      organizationId: ctx.organization.id,
      orderId,
      uuid: createId(),
      menuItemId,
      comboParentLineId: parent ?? null,
      productNameSnapshot: name,
      qty,
      unitPriceCents: 0,
      subtotalExclCents: 0,
      taxCents: 0,
      subtotalInclCents: 0,
      taxSnapshotJson: [],
    },
  });
}

beforeAll(async () => {
  const { organization, branch } = await createRestaurant("dia");
  const mexico = await branch("mexico", "America/Mexico_City");
  const tijuana = await branch("tijuana", "America/Tijuana");
  [mexicoId, tijuanaId] = [mexico.id, tijuana.id];
  const user = await prisma.user.create({ data: { name: "D", email: `dia-${tag}@test.local` } });
  const category = await prisma.menuCategory.create({
    data: { organizationId: organization.id, name: "Todo" },
  });
  const item = async (name: string, costCents: number) =>
    (
      await prisma.menuItem.create({
        data: {
          organizationId: organization.id,
          categoryId: category.id,
          name,
          basePriceCents: 10_000,
          costCents,
        },
      })
    ).id;
  itemIds = {
    taco: await item("Taco", 2_000),
    water: await item("Agua", 0),
    combo: await item("Combo", 9_999),
  };
  ctx = {
    organization,
    location: mexico,
    locations: [mexico, tijuana],
    tenantCtx: {
      organizationId: organization.id,
      locationId: mexico.id,
      userId: user.id,
      role: "owner",
    },
  } as unknown as TenantSessionContext;
});

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
  await prisma.$disconnect();
});

describe("loadOwnerDayReport", () => {
  it("adds up each branch in its own time, without tips, refunds or unpaid bills", async () => {
    const base = { organizationId: ctx.organization.id, locationId: mexicoId };
    // 2 p.m. in Mexico City on December 18.
    const lunch = await sell({
      ...base,
      paidAt: "2026-12-18T20:00:00Z",
      totalCents: 13_600,
      tipCents: 2_000,
      subtotalExclCents: 10_000,
    });
    const combo = await addLine(lunch, itemIds.combo, "Combo", 1);
    await addLine(lunch, itemIds.taco, "Taco", 1, combo.id);
    await addLine(lunch, itemIds.taco, "Taco", 2);
    await addLine(lunch, itemIds.water, "Agua", 1);
    await sell({
      ...base,
      paidAt: "2026-12-18T21:30:00Z",
      totalCents: -1_160,
      subtotalExclCents: -1_000,
      isRefund: true,
    });
    for (const state of ["DRAFT", "CANCELLED"] as const) {
      await sell({
        ...base,
        paidAt: "2026-12-18T20:00:00Z",
        totalCents: 99_900,
        subtotalExclCents: 90_000,
        state,
      });
    }
    // 07:30 UTC on the 19th: already the 19th in Mexico City, still the 18th at 11 p.m. in Tijuana.
    const late = { paidAt: "2026-12-19T07:30:00Z", totalCents: 5_800, subtotalExclCents: 5_000 };
    await sell({ ...base, ...late });
    await sell({ ...base, ...late, locationId: tijuanaId });
    await sell({
      ...base,
      paidAt: "2026-12-11T20:00:00Z",
      totalCents: 8_120,
      subtotalExclCents: 7_000,
    });
    const stranger = await createRestaurant("ajeno");
    const foreign = await stranger.branch("otra", "America/Mexico_City");
    await sell({ ...late, organizationId: stranger.organization.id, locationId: foreign.id });

    const report = await loadOwnerDayReport(ctx, { day: "2026-12-18", selectedBranchId: null });
    expect(report.totals).toEqual({
      orders: 2,
      salesCents: 11_600 - 1_160 + 5_800,
      refundsCents: 1_160,
      tipsCents: 2_000,
      averageTicketCents: 8_700,
      // 14,000 without taxes minus three tacos; the combo's own cost would count them twice.
      profitCents: 14_000 - 6_000,
      marginPct: 57,
    });
    expect(report.lastWeek).toEqual({ salesCents: 8_120, changePct: 100 });
    expect(report.hours.filter((point) => point.salesCents !== 0)).toEqual([
      { hour: 14, salesCents: 11_600, lastWeekCents: 8_120 },
      { hour: 15, salesCents: -1_160, lastWeekCents: 0 },
      { hour: 23, salesCents: 5_800, lastWeekCents: 0 },
    ]);
    expect(report.dishesWithoutCost).toEqual(["Agua"]);
    expect(report.branches.map(({ name, totals }) => [name, totals.salesCents])).toEqual([
      ["mexico", 10_440],
      ["tijuana", 5_800],
    ]);
  });
});
