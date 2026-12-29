import { describe, expect, it } from "vitest";
import { hasPosPermission } from "@dolphin/db";
import { createMemoryStorageAdapter } from "@dolphin/domain";
import {
  claimReadyOrderSchema,
  countPendingOfflineRoundsForOrder,
  createWaiterOfflineQueue,
  evaluateWaiterPermission,
  fireWaiterCourseSchema,
  getPendingOfflineLinesForOrder,
  openWaiterTableSchema,
  requestWaiterBillSchema,
  resolveServerOrderSource,
  sendKitchenMessageSchema,
  submitWaiterRoundSchema,
  type SubmitWaiterRoundInput,
} from "../waiter";

describe("Waiter Zod schemas", () => {
  it("validates openWaiterTableSchema defaults and guest count bounds", () => {
    const parsed = openWaiterTableSchema.parse({ tableId: "tbl_4" });
    expect(parsed).toEqual({ tableId: "tbl_4", guestCount: 2 });

    expect(openWaiterTableSchema.safeParse({ tableId: "", guestCount: 2 }).success).toBe(false);
    expect(openWaiterTableSchema.safeParse({ tableId: "tbl_4", guestCount: 0 }).success).toBe(false);
    expect(openWaiterTableSchema.safeParse({ tableId: "tbl_4", guestCount: 51 }).success).toBe(false);
    expect(
      openWaiterTableSchema.safeParse({ tableId: "tbl_4", guestCount: 6, clientUuid: "uuid-1" }).success,
    ).toBe(true);
  });

  it("validates submitWaiterRoundSchema and strips client discount/price tampering fields", () => {
    const round = submitWaiterRoundSchema.parse({
      clientRoundUuid: "round-uuid-1",
      orderId: "ord_1",
      orderKitchenNote: "  Alergia severa a mariscos  ",
      hasAllergy: true,
      lines: [
        {
          clientLineUuid: "line-uuid-1",
          menuItemId: "item_1",
          qty: 2,
          selectedModifiers: [{ groupId: "mg_1", optionId: "mo_1" }],
          kitchenNote: "Sin cebolla",
        },
      ],
    });
    expect(round.orderKitchenNote).toBe("Alergia severa a mariscos");
    expect(round.lines[0]?.comboSelections).toEqual([]);
    expect("discountBps" in (round.lines[0] ?? {})).toBe(false);

    expect(
      submitWaiterRoundSchema.safeParse({ clientRoundUuid: "r1", orderId: "ord_1", lines: [] }).success,
    ).toBe(false);
    expect(
      submitWaiterRoundSchema.safeParse({
        clientRoundUuid: "r1",
        orderId: "ord_1",
        lines: [{ clientLineUuid: "l1", menuItemId: "item_1", qty: 0 }],
      }).success,
    ).toBe(false);
  });

  it("validates course fire, ready claim, pre-bill, and kitchen messages", () => {
    expect(fireWaiterCourseSchema.safeParse({ orderId: "ord_1", courseId: "crs_1" }).success).toBe(true);
    expect(claimReadyOrderSchema.safeParse({ orderId: "ord_1" }).success).toBe(true);
    expect(requestWaiterBillSchema.safeParse({ orderId: "ord_1" }).success).toBe(true);

    const msg = sendKitchenMessageSchema.parse({
      orderId: "ord_4",
      tableName: "Mesa 4",
      message: "  Mesa 4 apura bebidas  ",
    });
    expect(msg.message).toBe("Mesa 4 apura bebidas");
    expect(sendKitchenMessageSchema.safeParse({ message: "a" }).success).toBe(false);
  });
});

describe("Waiter server-side RBAC guards", () => {
  it("lets everyone who takes orders work with tables, and keeps the kitchen out", () => {
    for (const role of ["SUPERVISED", "RESTRICTIVE", "CASHIER", "MANAGER"] as const) {
      const canTakeOrders = hasPosPermission(role, "canTakeOrders");
      expect(evaluateWaiterPermission({ canTakeOrders }).allowed).toBe(true);
    }
    const canTakeOrders = hasPosPermission("KITCHEN", "canTakeOrders");
    expect(evaluateWaiterPermission({ canTakeOrders }).allowed).toBe(false);
  });

  it("derives server order source safely", () => {
    expect(resolveServerOrderSource("SUPERVISED", "owner")).toBe("WAITER");
    expect(resolveServerOrderSource("MANAGER", "waiter")).toBe("POS");
    expect(resolveServerOrderSource(null, "waiter")).toBe("WAITER");
    expect(resolveServerOrderSource(null, "cashier")).toBe("POS");
  });
});

describe("Waiter offline round queue & timer formatting", () => {
  it("deduplicates queued rounds by clientRoundUuid and replays cleanly", async () => {
    const queue = createWaiterOfflineQueue(createMemoryStorageAdapter());
    const sampleInput: SubmitWaiterRoundInput = {
      clientRoundUuid: "round-offline-1",
      orderId: "ord_4",
      lines: [
        {
          clientLineUuid: "line-offline-1",
          menuItemId: "item_taco",
          qty: 3,
          selectedModifiers: [],
          comboSelections: [],
          kitchenNote: "Sin cebolla",
        },
      ],
    };

    const payload = {
      input: sampleInput,
      tableName: "Mesa 4",
      lineSummaries: [{ name: "Tacos Gobernador", qty: 3, subtotalCents: 70500, kitchenNote: "Sin cebolla" }],
      createdAtIso: "2026-12-09T01:00:00.000Z",
    };

    queue.enqueue({
      entityId: "ord_4",
      action: "SUBMIT_WAITER_ROUND",
      payload,
      idempotencyKey: sampleInput.clientRoundUuid,
    });
    queue.enqueue({
      entityId: "ord_4",
      action: "SUBMIT_WAITER_ROUND",
      payload,
      idempotencyKey: sampleInput.clientRoundUuid,
    });

    const loaded = queue.load();
    expect(loaded).toHaveLength(1);
    expect(countPendingOfflineRoundsForOrder(loaded, "ord_4")).toBe(1);
    expect(getPendingOfflineLinesForOrder(loaded, "ord_4")).toHaveLength(1);

    const drainRes = await queue.drain(async (mut) => {
      expect(mut.idempotencyKey).toBe("round-offline-1");
      return { status: 200 };
    });

    expect(drainRes.status).toBe("drained");
    expect(drainRes.syncedCount).toBe(1);
    expect(queue.load()).toHaveLength(0);
  });
});
