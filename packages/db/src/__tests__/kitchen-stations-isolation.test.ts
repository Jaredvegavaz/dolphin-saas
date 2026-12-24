import { TaxZone, type PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createId,
  createPrismaClient,
  getTenantDb,
  TenantIsolationError,
  withTenantTransaction,
} from "../index";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";

async function createKitchen(client: PrismaClient, tag: string) {
  const org = await client.organization.create({
    data: { name: `Kitchen Org ${tag}`, slug: `kitchen-org-${tag}` },
  });
  const location = await client.location.create({
    data: {
      organizationId: org.id,
      name: `Sucursal ${tag}`,
      slug: `sucursal-${tag}`,
      taxZone: TaxZone.GENERAL_16,
    },
  });
  const category = await client.menuCategory.create({
    data: { organizationId: org.id, name: `Tacos ${tag}` },
  });
  const station = await client.kitchenStation.create({
    data: { organizationId: org.id, locationId: location.id, name: "Cocina caliente" },
  });
  const route = await client.kitchenStationRoute.create({
    data: {
      organizationId: org.id,
      locationId: location.id,
      stationId: station.id,
      categoryId: category.id,
    },
  });
  return {
    orgId: org.id,
    locationId: location.id,
    categoryId: category.id,
    stationId: station.id,
    routeId: route.id,
  };
}

describe("Kitchen stations isolation (KitchenStation, KitchenStationRoute)", () => {
  let client: PrismaClient;
  let a: Awaited<ReturnType<typeof createKitchen>>;
  let b: Awaited<ReturnType<typeof createKitchen>>;

  beforeAll(async () => {
    client = createPrismaClient(TEST_DB_URL);
    const tag = createId().slice(0, 8);
    a = await createKitchen(client, `a-${tag}`);
    b = await createKitchen(client, `b-${tag}`);
  });

  afterAll(async () => {
    await client.organization.deleteMany({ where: { id: { in: [a.orgId, b.orgId] } } });
    await client.$disconnect();
  });

  it("only lists the kitchens of the current organization", async () => {
    const db = getTenantDb({ organizationId: a.orgId }, client);
    expect((await db.kitchenStation.findMany()).map((s) => s.id)).toEqual([a.stationId]);
    expect((await db.kitchenStationRoute.findMany()).map((r) => r.id)).toEqual([a.routeId]);
    expect(await db.kitchenStation.findUnique({ where: { id: b.stationId } })).toBeNull();
  });

  it("enforces it in the database too", async () => {
    await withTenantTransaction(
      { organizationId: a.orgId },
      async (tx) => {
        const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "KitchenStation"`;
        expect(rows.map((row) => row.id)).toEqual([a.stationId]);
        const routes = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "KitchenStationRoute"`;
        expect(routes.map((row) => row.id)).toEqual([a.routeId]);
      },
      client,
    );
  });

  it("refuses to change another organization's kitchen", async () => {
    const db = getTenantDb({ organizationId: a.orgId }, client);
    await expect(
      db.kitchenStation.update({ where: { id: b.stationId }, data: { name: "Robada" } }),
    ).rejects.toThrow();
    await expect(
      db.kitchenStation.create({
        data: { organizationId: b.orgId, locationId: b.locationId, name: "Intrusa" },
      }),
    ).rejects.toThrow(TenantIsolationError);
  });

  it("allows one kitchen per category and a single target per route", async () => {
    const base = { organizationId: a.orgId, locationId: a.locationId, stationId: a.stationId };
    await expect(
      client.kitchenStationRoute.create({ data: { ...base, categoryId: a.categoryId } }),
    ).rejects.toThrow();
    await expect(client.kitchenStationRoute.create({ data: base })).rejects.toThrow();
  });

  it("keeps the shift when its kitchen is deleted", async () => {
    const base = { organizationId: a.orgId, locationId: a.locationId };
    const station = await client.kitchenStation.create({ data: { ...base, name: "Temporal" } });
    const employee = await client.employee.create({ data: { ...base, fullName: "Elena" } });
    const shift = await client.shiftAssignment.create({
      data: {
        ...base,
        employeeId: employee.id,
        kitchenStationId: station.id,
        shiftDate: new Date("2026-12-24T00:00:00Z"),
        startsAt: new Date("2026-12-24T14:00:00Z"),
        endsAt: new Date("2026-12-24T22:00:00Z"),
      },
    });
    await client.kitchenStation.delete({ where: { id: station.id } });
    const kept = await client.shiftAssignment.findUniqueOrThrow({ where: { id: shift.id } });
    expect(kept.kitchenStationId).toBeNull();
  });
});
