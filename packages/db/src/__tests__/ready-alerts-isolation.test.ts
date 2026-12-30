import type { PrismaClient } from "@prisma/client";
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

async function createPhone(client: PrismaClient, tag: string, endpoint: string) {
  const org = await client.organization.create({
    data: { name: `Alerts ${tag}`, slug: `alerts-${tag}` },
  });
  const location = await client.location.create({
    data: { organizationId: org.id, name: "Centro", slug: `centro-${tag}` },
  });
  const device = await client.readyAlertDevice.create({
    data: { organizationId: org.id, locationId: location.id, endpoint, p256dh: "k", auth: "a" },
  });
  return { organizationId: org.id, locationId: location.id, deviceId: device.id };
}

describe("Ready alert phones isolation", () => {
  const tag = createId().slice(0, 8);
  const endpoint = `https://web.push.apple.com/${tag}`;
  let client: PrismaClient;
  let a: Awaited<ReturnType<typeof createPhone>>;
  let b: Awaited<ReturnType<typeof createPhone>>;

  beforeAll(async () => {
    client = createPrismaClient(TEST_DB_URL);
    // Someone who works in two restaurants uses the same phone in both.
    a = await createPhone(client, `a-${tag}`, endpoint);
    b = await createPhone(client, `b-${tag}`, endpoint);
  });

  afterAll(async () => {
    await client.organization.deleteMany({
      where: { id: { in: [a.organizationId, b.organizationId] } },
    });
    await client.$disconnect();
  });

  const contextOf = ({ organizationId, locationId }: typeof a) => ({
    organizationId,
    locationId,
    userId: "alerts-test",
    role: "manager" as const,
  });

  it("only sees and removes the phones of its own restaurant", async () => {
    const seen = await getTenantDb(contextOf(a), client).readyAlertDevice.findMany();
    expect(seen.map((device) => device.id)).toEqual([a.deviceId]);

    const removed = await withTenantTransaction(
      contextOf(a),
      (tx) => tx.readyAlertDevice.deleteMany({ where: { endpoint } }),
      client,
    );
    expect(removed.count).toBe(1);
    expect(await client.readyAlertDevice.count({ where: { id: b.deviceId } })).toBe(1);
  });

  it("is protected by the database itself", async () => {
    const rows = await withTenantTransaction(
      contextOf(a),
      (tx) => tx.$queryRaw<{ id: string }[]>`SELECT id FROM "ReadyAlertDevice"`,
      client,
    );
    expect(rows.map((row) => row.id)).not.toContain(b.deviceId);
  });

  it("does not let a restaurant write into another one", async () => {
    await expect(
      getTenantDb(contextOf(a), client).readyAlertDevice.create({
        data: {
          organizationId: b.organizationId,
          locationId: b.locationId,
          endpoint: `${endpoint}-x`,
          p256dh: "k",
          auth: "a",
        },
      }),
    ).rejects.toThrow(TenantIsolationError);
  });
});
