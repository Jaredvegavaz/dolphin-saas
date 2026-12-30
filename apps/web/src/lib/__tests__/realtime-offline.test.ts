import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OfflineMutationQueue } from "@dolphin/domain";
import type { TenantDbClient } from "@dolphin/db";
import { DolphinOfflineDb } from "../offline/db";
import {
  createDexieStorageAdapter,
  type KvStoreTableLike,
  type OfflineKvDatabaseLike,
} from "../offline/dexie-storage-adapter";
import { publishBranchEvent } from "../realtime/publish";

const { mockGetSession, mockGetTenantDb, mockPrisma } = vi.hoisted(() => ({
  mockGetSession: vi.fn(),
  mockGetTenantDb: vi.fn(),
  mockPrisma: { member: { findMany: vi.fn() } },
}));

vi.mock("../session", () => ({ getServerSession: mockGetSession }));

vi.mock("@dolphin/db", async () => {
  const actual = await vi.importActual<typeof import("@dolphin/db")>("@dolphin/db");
  return { ...actual, prisma: mockPrisma, getTenantDb: mockGetTenantDb };
});

vi.mock("@dolphin/db/live", async () => {
  const actual = await vi.importActual<typeof import("@dolphin/db/live")>("@dolphin/db/live");
  return {
    ...actual,
    liveListener: {
      subscribe: ({ onListening }: { onListening: (listening: boolean) => void }) => {
        onListening(true);
        return () => undefined;
      },
    },
  };
});

import { GET as getRealtimeEvents } from "../../app/api/realtime/events/route";
import { createLiveStream } from "../realtime/live-stream";

function createInMemoryKvDb(): {
  db: OfflineKvDatabaseLike;
  rows: Map<string, { key: string; namespace: string; value: string; updatedAt: string }>;
} {
  const rows = new Map<
    string,
    { key: string; namespace: string; value: string; updatedAt: string }
  >();
  const kvStore: KvStoreTableLike = {
    where: () => ({
      equals: (ns: string) => ({
        toArray: async () =>
          Array.from(rows.values()).filter((row) => row.namespace === ns),
        delete: async () => {
          let count = 0;
          for (const [k, row] of rows.entries()) {
            if (row.namespace === ns) {
              rows.delete(k);
              count += 1;
            }
          }
          return count;
        },
      }),
    }),
    put: async (record) => {
      rows.set(record.key, record);
      return record.key;
    },
    delete: async (key) => {
      rows.delete(key);
    },
  };
  return { db: { kvStore }, rows };
}

function mockAuthenticatedBranch(events: unknown[] = []): void {
  mockGetSession.mockResolvedValue({
    user: { id: "usr_01" },
    session: { activeOrganizationId: "org_01", activeLocationId: "loc_01" },
  });
  mockPrisma.member.findMany.mockResolvedValue([
    {
      organizationId: "org_01",
      role: "manager",
      organization: { onboardingCompleted: true },
    },
  ]);
  mockGetTenantDb.mockReturnValue({
    location: {
      findMany: vi.fn().mockResolvedValue([{ id: "loc_01", isPrimary: true }]),
    },
    realtimeEvent: {
      findMany: vi.fn().mockResolvedValue(events),
    },
  });
}

describe("publishBranchEvent", () => {
  const baseCtx = {
    organizationId: "org_01",
    locationId: "loc_01",
    userId: "usr_01",
    role: "manager",
  };

  it("persists a RealtimeEvent row and skips broadcast when Supabase env is absent", async () => {
    const createdAt = new Date("2026-12-09T01:00:00.000Z");
    const createMock = vi.fn().mockResolvedValue({
      id: "evt_01",
      organizationId: "org_01",
      locationId: "loc_01",
      channel: "kds",
      eventType: "ORDER_CREATED",
      entityId: "ord_01",
      payloadJson: { ticketCode: "A-101" },
      createdAt,
      updatedAt: createdAt,
    });
    const fakeDb = { realtimeEvent: { create: createMock } } as unknown as TenantDbClient;
    const fetchMock = vi.fn();

    const result = await publishBranchEvent(
      baseCtx,
      {
        channel: "kds",
        eventType: "ORDER_CREATED",
        entityId: "ord_01",
        payload: { ticketCode: "A-101" },
      },
      { db: fakeDb, fetchFn: fetchMock, env: {} },
    );

    expect(createMock).toHaveBeenCalledWith({
      data: {
        organizationId: "org_01",
        locationId: "loc_01",
        channel: "kds",
        eventType: "ORDER_CREATED",
        entityId: "ord_01",
        payloadJson: { ticketCode: "A-101" },
      },
    });
    expect(result).toEqual({
      id: "evt_01",
      organizationId: "org_01",
      locationId: "loc_01",
      channel: "kds",
      eventType: "ORDER_CREATED",
      entityId: "ord_01",
      payload: { ticketCode: "A-101" },
      createdAt: "2026-12-09T01:00:00.000Z",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fires non-blocking Supabase broadcast when configured and swallows fetch errors", async () => {
    const createdAt = new Date("2026-12-09T01:05:00.000Z");
    const fakeDb = {
      realtimeEvent: {
        create: vi.fn().mockResolvedValue({
          id: "evt_02",
          organizationId: "org_01",
          locationId: "loc_01",
          channel: "waiter",
          eventType: "PING_WAITER",
          entityId: "tbl_04",
          payloadJson: { tableName: "Mesa 4" },
          createdAt,
          updatedAt: createdAt,
        }),
      },
    } as unknown as TenantDbClient;
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));

    const result = await publishBranchEvent(
      baseCtx,
      {
        channel: "waiter",
        eventType: "PING_WAITER",
        entityId: "tbl_04",
        payload: { tableName: "Mesa 4" },
      },
      {
        db: fakeDb,
        fetchFn: fetchMock,
        env: {
          SUPABASE_URL: "https://demo.supabase.co/",
          SUPABASE_SERVICE_ROLE_KEY: "service-role-secret",
        },
      },
    );

    expect(result.id).toBe("evt_02");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe("https://demo.supabase.co/realtime/v1/api/broadcast");
    expect(init.method).toBe("POST");
  });

  it("throws when ctx.locationId is missing", async () => {
    await expect(
      publishBranchEvent(
        { organizationId: "org_01" },
        { channel: "kds", eventType: "PING", payload: {} },
      ),
    ).rejects.toThrow("publishBranchEvent requires ctx.locationId");
  });
});

describe("GET /api/realtime/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for invalid query parameters", async () => {
    const res = await getRealtimeEvents(
      new Request("http://localhost/api/realtime/events?mode=invalid&since=not-a-date"),
    );
    expect(res.status).toBe(400);
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetSession.mockResolvedValue(null);
    const res = await getRealtimeEvents(
      new Request("http://localhost/api/realtime/events?mode=json&channel=kds"),
    );
    expect(res.status).toBe(401);
  });

  it("returns tenant-scoped JSON events when mode=json", async () => {
    const createdAt = new Date("2026-12-09T01:10:00.000Z");
    mockAuthenticatedBranch([
      {
        id: "evt_10",
        organizationId: "org_01",
        locationId: "loc_01",
        channel: "kds",
        eventType: "BUMPED_READY",
        entityId: "ord_10",
        payloadJson: { orderNumber: 12 },
        createdAt,
      },
    ]);

    const res = await getRealtimeEvents(
      new Request(
        "http://localhost/api/realtime/events?mode=json&channel=kds&since=2026-12-09T01:00:00.000Z",
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as {
      locationId: string;
      channel: string;
      events: Array<{ id: string }>;
    };
    expect(body.locationId).toBe("loc_01");
    expect(body.channel).toBe("kds");
    expect(body.events).toHaveLength(1);
    expect(body.events[0]?.id).toBe("evt_10");
  });

  it("streams SSE ready handshake and closes cleanly on abort", async () => {
    mockAuthenticatedBranch([]);
    const controller = new AbortController();
    const res = await getRealtimeEvents(
      new Request("http://localhost/api/realtime/events?topics=orders", {
        signal: controller.signal,
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    const reader = res.body?.getReader();
    expect(reader).toBeDefined();

    await reader!.read();
    const ready = await reader!.read();
    const text = new TextDecoder().decode(ready.value);
    expect(text).toContain("event: ready");
    expect(text).toContain("data: loc_01");

    controller.abort();
    const afterAbort = await reader!.read();
    expect(afterAbort.done).toBe(true);
  });

  it("asks the screen to reconnect before the host cuts the stream", async () => {
    vi.useFakeTimers();
    try {
      const res = createLiveStream(
        new Request("http://localhost/api/realtime/events"),
        "loc_01",
        ["orders"],
      );
      const body = res.text();
      await vi.advanceTimersByTimeAsync(290_000);
      expect(await body).toMatch(/event: renew\ndata: loc_01\n\n$/);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Dexie offline schema and storage adapter", () => {
  it("defines kvStore, draftOrders, and paidOrderBackups tables in DolphinOfflineDb", () => {
    const db = new DolphinOfflineDb("dolphin_test_schema", {
      indexedDB: undefined,
    });
    expect(db.tables.map((t) => t.name).sort()).toEqual([
      "draftOrders",
      "kvStore",
      "paidOrderBackups",
    ]);
  });

  it("integrates synchronously with @dolphin/domain OfflineMutationQueue and persists to Dexie kvStore", async () => {
    const { db, rows } = createInMemoryKvDb();
    const adapter = createDexieStorageAdapter("kds:org_01:loc_01", {
      db,
      autoHydrate: false,
      useLocalStorageMirror: false,
    });
    const queue = new OfflineMutationQueue({
      storage: adapter,
      generateId: () => "mut_1",
      nowIso: () => "2026-12-09T01:20:00.000Z",
    });

    queue.enqueue({
      entityId: "ord_99",
      action: "BUMPED_READY",
      payload: { station: "Parrilla" },
    });
    expect(queue.load()).toHaveLength(1);
    await adapter.flush();
    expect(rows.size).toBe(1);

    const hydratedAdapter = createDexieStorageAdapter("kds:org_01:loc_01", {
      db,
      autoHydrate: false,
      useLocalStorageMirror: false,
    });
    await hydratedAdapter.hydrate();
    const rehydratedQueue = new OfflineMutationQueue({ storage: hydratedAdapter });
    expect(rehydratedQueue.load()).toHaveLength(1);
    expect(rehydratedQueue.load()[0]?.entityId).toBe("ord_99");

    await hydratedAdapter.clearNamespace();
    expect(rows.size).toBe(0);
    expect(rehydratedQueue.load()).toEqual([]);
  });
});

describe("PWA manifest and service worker", () => {
  it.each([
    ["manifest.json", "Dolphin", "/app"],
    ["manifest-caja.json", "Dolphin Caja", "/pos"],
    ["manifest-meseros.json", "Dolphin Meseros", "/meseros"],
    ["manifest-cocina.json", "Dolphin Cocina", "/cocina"],
  ])("installs %s as its own app", (file, name, path) => {
    const raw = readFileSync(resolve(process.cwd(), "public", file), "utf8");
    const manifest = JSON.parse(raw) as {
      id: string;
      name: string;
      start_url: string;
      scope: string;
      icons: Array<{ src: string; purpose: string }>;
    };
    expect(manifest.name).toBe(name);
    // Different ids and scopes are what lets the four icons live side by side on one device.
    expect([manifest.id, manifest.start_url, manifest.scope]).toEqual([path, path, path]);
    expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(process.cwd(), `public${icon.src}`))).toBe(true);
    }
  });

  it("configures sw.js for Network-First shell caching and /api/ bypass", () => {
    const swSource = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
    expect(swSource).toContain('"/pos"');
    expect(swSource).toContain('"/cocina"');
    expect(swSource).toContain('"/meseros"');
    expect(swSource).toContain('"/_next/static/"');
    expect(swSource).toContain('"/api/"');
    expect(swSource).toContain("networkFirst");
  });
});
