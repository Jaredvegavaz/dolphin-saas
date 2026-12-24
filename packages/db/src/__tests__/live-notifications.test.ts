import { TaxZone, type PrismaClient } from "@prisma/client";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createId, createPrismaClient, withTenantTransaction } from "../index";
import { createLiveListener } from "../live";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://dolphin:dolphin@localhost:5432/dolphin_test";

describe("Live notifications", () => {
  let client: PrismaClient;
  let orgId: string;
  let locationId: string;
  let otherLocationId: string;

  beforeAll(async () => {
    client = createPrismaClient(TEST_DB_URL);
    const tag = createId().slice(0, 8);
    const org = await client.organization.create({
      data: { name: `Live ${tag}`, slug: `live-${tag}` },
    });
    orgId = org.id;
    const createBranch = async (name: string) => {
      const location = await client.location.create({
        data: {
          organizationId: org.id,
          name: `Sucursal ${name}`,
          slug: `live-${name}-${tag}`,
          taxZone: TaxZone.GENERAL_16,
        },
      });
      return location.id;
    };
    [locationId, otherLocationId] = await Promise.all([createBranch("a"), createBranch("b")]);
  });

  afterAll(async () => {
    await client.organization.delete({ where: { id: orgId } });
    await client.$disconnect();
  });

  const createStation = (name: string, target = locationId) =>
    withTenantTransaction(
      { organizationId: orgId, locationId: target, userId: "live-test", role: "manager" },
      (tx) =>
        tx.kitchenStation.create({
          data: { organizationId: orgId, locationId: target, name },
        }),
      client,
    );

  it("tells only the branch that changed, and survives a lost connection", async () => {
    const listener = createLiveListener(() => TEST_DB_URL);
    const onChange = vi.fn();
    const onOther = vi.fn();
    const onPrint = vi.fn();
    const stops = [
      listener.subscribe({ locationId, topics: ["orders"], onChange }),
      listener.subscribe({ locationId: otherLocationId, topics: ["orders"], onChange: onOther }),
      listener.subscribe({ locationId, topics: ["print"], onChange: onPrint }),
    ];
    const admin = new Client({ connectionString: TEST_DB_URL });
    await admin.connect();
    const listening = async () =>
      (
        await admin.query(
          "SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND query = 'LISTEN dolphin_live'",
        )
      ).rows as Array<{ pid: number }>;
    await vi.waitFor(async () => expect(await listening()).toHaveLength(1), 3_000);

    // Every screen refreshes once when the server starts listening.
    await vi.waitFor(() => expect(onPrint).toHaveBeenCalledTimes(1), 3_000);
    for (const spy of [onChange, onOther, onPrint]) spy.mockClear();

    await createStation("Fría");
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith("orders"), 3_000);
    expect(onOther).not.toHaveBeenCalled();
    expect(onPrint).not.toHaveBeenCalled();

    onChange.mockClear();
    const [connection] = await listening();
    await admin.query("SELECT pg_terminate_backend($1)", [connection?.pid]);
    // Reconnecting refreshes everyone, because changes may have been missed.
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled(), 8_000);
    onChange.mockClear();
    await createStation("Caliente");
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled(), 3_000);

    for (const stop of stops) stop();
    await vi.waitFor(async () => expect(await listening()).toHaveLength(0), 3_000);
    await admin.end();
  }, 20_000);
});
