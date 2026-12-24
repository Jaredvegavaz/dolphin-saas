import { describe, expect, it } from "vitest";
import {
  OfflineMutationQueue,
  createMemoryStorageAdapter,
  applyOptimisticKdsMutation,
  applyPendingKdsMutations,
  type KdsOfflineActionType,
  type KdsOrderSnapshot,
  type StorageAdapter,
} from "./index";

describe("offline-queue domain module", () => {
  it("enqueues mutations in FIFO order and deduplicates by idempotencyKey", () => {
    let counter = 0;
    const queue = new OfflineMutationQueue<KdsOfflineActionType>({
      storage: createMemoryStorageAdapter(),
      storageKey: "test_queue",
      generateId: () => `id-${++counter}`,
      nowIso: () => "2026-10-14T18:00:00.000Z",
    });

    queue.enqueue({
      entityId: "ord-1",
      action: "kds_start_prep",
      payload: {},
      idempotencyKey: "uuid-1",
    });
    // Duplicate idempotencyKey is ignored
    queue.enqueue({
      entityId: "ord-1",
      action: "kds_start_prep",
      payload: {},
      idempotencyKey: "uuid-1",
    });
    queue.enqueue({
      entityId: "ord-1",
      action: "kds_bump_ready",
      payload: {},
      idempotencyKey: "uuid-2",
    });

    const loaded = queue.load();
    expect(loaded).toHaveLength(2);
    expect(loaded[0]?.idempotencyKey).toBe("uuid-1");
    expect(loaded[1]?.idempotencyKey).toBe("uuid-2");

    queue.clear();
    expect(queue.load()).toEqual([]);
  });

  it("applies generic and KDS optimistic reducers without mutating server snapshots", () => {
    const storage = createMemoryStorageAdapter();
    const queue = new OfflineMutationQueue<KdsOfflineActionType>({
      storage,
      nowIso: () => "2026-10-14T18:05:00.000Z",
    });

    const baseOrders: KdsOrderSnapshot[] = [
      {
        id: "ord-1",
        orderNumber: 10,
        status: "NEW",
        recallReason: null,
        pickedUpById: null,
        pickedUpByName: null,
        pickedUpAt: null,
        items: [{ id: "it-1", name: "Tacos", quantity: 3, completedQuantity: 0, isReady: false }],
      },
    ];

    queue.enqueue({ entityId: "ord-1", action: "kds_start_prep", payload: {} });
    queue.enqueue({ entityId: "ord-1", action: "kds_ack_allergy", payload: {} });
    queue.enqueue({
      entityId: "ord-1",
      action: "kds_update_item_units",
      payload: { itemId: "it-1", completedQuantity: 2 },
    });
    queue.enqueue({
      entityId: "ord-1",
      action: "kds_toggle_item",
      payload: { itemId: "it-1", isReady: true },
    });
    queue.enqueue({ entityId: "ord-1", action: "kds_bump_ready", payload: {} });
    queue.enqueue({
      entityId: "ord-1",
      action: "kds_mark_picked_up",
      payload: { pickedUpByName: "Milo" },
    });

    const optimistic = queue.applyOptimistic(baseOrders, (orders, mut) =>
      applyPendingKdsMutations(orders, [mut])
    );

    expect(optimistic[0]?.status).toBe("READY");
    expect(optimistic[0]?.allergyAckAt).toBe("2026-10-14T18:05:00.000Z");
    expect(optimistic[0]?.pickedUpByName).toBe("Milo");
    expect(optimistic[0]?.items[0]?.completedQuantity).toBe(3);
    // Original snapshot untouched
    expect(baseOrders[0]?.status).toBe("NEW");

    // Recall + ack modification branch coverage
    const recalled = applyOptimisticKdsMutation(
      optimistic[0]!,
      "kds_recall",
      { reason: "Faltó salsa" },
      "2026-10-14T18:06:00.000Z"
    );
    expect(recalled.status).toBe("PREPARING");
    expect(recalled.recallReason).toBe("Faltó salsa");
    expect(recalled.items[0]?.isReady).toBe(false);

    const modAcked = applyOptimisticKdsMutation(
      { ...recalled, kdsModificationNote: "Cambio" },
      "kds_ack_modification"
    );
    expect(modAcked.kdsModificationNote).toBeNull();
    expect(applyPendingKdsMutations(baseOrders, [])).toEqual(baseOrders);
  });

  it("finishes and recalls only the given dishes when a kitchen acts on its part", () => {
    const order = {
      id: "o",
      orderNumber: 1,
      status: "PREPARING",
      items: [
        { id: "cold", name: "Ceviche", quantity: 2, completedQuantity: 0, isReady: false },
        { id: "hot", name: "Tacos", quantity: 1, completedQuantity: 0, isReady: false },
      ],
    };
    const partial = applyOptimisticKdsMutation(order, "kds_bump_ready", { lineIds: ["cold"] });
    expect(partial.status).toBe("PREPARING");
    expect(partial.items.map((item) => item.isReady)).toEqual([true, false]);

    const complete = applyOptimisticKdsMutation(partial, "kds_bump_ready", { lineIds: ["hot"] });
    expect(complete.status).toBe("READY");

    const recalled = applyOptimisticKdsMutation(complete, "kds_recall", { lineIds: ["hot"] });
    expect(recalled.status).toBe("PREPARING");
    expect(recalled.items.map((item) => item.completedQuantity)).toEqual([2, 0]);
  });

  it("captures 400/404/409 conflicts and pauses on 401/403 auth or network errors", async () => {
    const queue = new OfflineMutationQueue<KdsOfflineActionType>({
      storage: createMemoryStorageAdapter(),
    });

    queue.enqueue({ entityId: "o1", action: "kds_start_prep", payload: {}, idempotencyKey: "k1" });
    queue.enqueue({ entityId: "o2", action: "kds_bump_ready", payload: {}, idempotencyKey: "k2" });
    queue.enqueue({ entityId: "o3", action: "kds_recall", payload: {}, idempotencyKey: "k3" });
    queue.enqueue({ entityId: "o4", action: "kds_ack_allergy", payload: {}, idempotencyKey: "k4" });

    // 1st -> 200 OK; 2nd -> 409 Conflict; 3rd -> 401 Auth Pause (stops before 4th)
    const authRes = await queue.drain(async (mut) => {
      if (mut.idempotencyKey === "k1") return { status: 200 };
      if (mut.idempotencyKey === "k2") return { status: 409, errorMessage: "Versión desactualizada" };
      if (mut.idempotencyKey === "k3") return { status: 401 };
      return { status: 200 };
    });

    expect(authRes.status).toBe("auth_required");
    expect(authRes.syncedCount).toBe(1);
    expect(authRes.conflicts).toHaveLength(1);
    expect(authRes.conflicts[0]).toMatchObject({
      entityId: "o2",
      statusCode: 409,
      message: "Versión desactualizada",
    });
    expect(authRes.remainingCount).toBe(2); // k3 and k4 still queued

    // Next attempt hits 503 offline on k3
    const offlineRes = await queue.drain(async () => ({ status: 503 }));
    expect(offlineRes.status).toBe("offline");
    expect(offlineRes.remainingCount).toBe(2);

    // Network throw hits offline
    const throwRes = await queue.drain(async () => {
      throw new Error("Network down");
    });
    expect(throwRes.status).toBe("offline");

    // Finally 404 on k3 + 200 on k4 drains completely
    const finalRes = await queue.drain(async (mut) => {
      if (mut.idempotencyKey === "k3") return { status: 404 };
      return { status: 200 };
    });
    expect(finalRes.status).toBe("drained");
    expect(finalRes.syncedCount).toBe(1);
    expect(finalRes.conflicts).toHaveLength(1);
    expect(finalRes.remainingCount).toBe(0);
  });

  it("recovers gracefully from corrupt or throwing storage adapters", () => {
    const brokenStorage: StorageAdapter = {
      getItem: () => "{not-json",
      setItem: () => {
        throw new Error("QuotaExceeded");
      },
      removeItem: () => {},
    };
    const queue = new OfflineMutationQueue({ storage: brokenStorage });
    expect(queue.load()).toEqual([]);
    expect(() =>
      queue.enqueue({ entityId: "o1", action: "test", payload: {} })
    ).not.toThrow();
  });
});
