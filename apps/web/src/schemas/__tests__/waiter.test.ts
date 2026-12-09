import { describe, expect, it } from "vitest";
import { hasPosPermission } from "@dolphin/db";
import { createMemoryStorageAdapter } from "@dolphin/domain";
import {
  claimReadyOrderSchema,
  countPendingOfflineRoundsForOrder,
  createWaiterOfflineQueue,
  evaluateWaiterPermission,
  fireWaiterCourseSchema,
  formatWaiterTimer,
  getPendingOfflineLinesForOrder,
  openWaiterTableSchema,
  requestWaiterBillSchema,
  resolveServerOrderSource,
  sendKitchenMessageSchema,
  submitWaiterRoundSchema,
  voidWaiterOrderAccountSchema,
  voidWaiterOrderLineSchema,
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

  it("validates course fire, ready claim, pre-bill, kitchen messages and void schemas", () => {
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

    expect(voidWaiterOrderLineSchema.safeParse({ orderId: "ord_1", lineId: "ln_1" }).success).toBe(true);
    expect(
      voidWaiterOrderAccountSchema.safeParse({ orderId: "ord_1", reason: "Cliente se retiró" }).success,
    ).toBe(true);
    expect(voidWaiterOrderAccountSchema.safeParse({ orderId: "ord_1", reason: "no" }).success).toBe(false);
  });
});

describe("Waiter server-side RBAC guards", () => {
  it("allows SUPERVISED waiters to operate floor & kitchen rounds, while blocking sent voids and discounts", () => {
    const waiterPerms = {
      canTakeOrders: hasPosPermission("SUPERVISED", "canTakeOrders"),
      canVoidOrDiscount: hasPosPermission("SUPERVISED", "canVoidOrDiscount"),
    };

    expect(evaluateWaiterPermission(waiterPerms, "OPEN_TABLE").allowed).toBe(true);
    expect(evaluateWaiterPermission(waiterPerms, "ADD_ROUND").allowed).toBe(true);
    expect(evaluateWaiterPermission(waiterPerms, "FIRE_COURSE").allowed).toBe(true);
    expect(evaluateWaiterPermission(waiterPerms, "CLAIM_READY").allowed).toBe(true);
    expect(evaluateWaiterPermission(waiterPerms, "REQUEST_PRE_BILL").allowed).toBe(true);
    expect(evaluateWaiterPermission(waiterPerms, "SEND_KITCHEN_MESSAGE").allowed).toBe(true);
    expect(evaluateWaiterPermission(waiterPerms, "CANCEL_UNSENT_LINE").allowed).toBe(true);

    expect(evaluateWaiterPermission(waiterPerms, "VOID_SENT_ITEM").allowed).toBe(false);
    expect(evaluateWaiterPermission(waiterPerms, "VOID_ORDER").allowed).toBe(false);
    expect(evaluateWaiterPermission(waiterPerms, "APPLY_DISCOUNT").allowed).toBe(false);
  });

  it("blocks RESTRICTIVE operators from voiding sent items and blocks KITCHEN from waiter actions", () => {
    const restrictivePerms = {
      canTakeOrders: hasPosPermission("RESTRICTIVE", "canTakeOrders"),
      canVoidOrDiscount: hasPosPermission("RESTRICTIVE", "canVoidOrDiscount"),
    };
    expect(evaluateWaiterPermission(restrictivePerms, "ADD_ROUND").allowed).toBe(true);
    expect(evaluateWaiterPermission(restrictivePerms, "VOID_SENT_ITEM").allowed).toBe(false);
    expect(evaluateWaiterPermission(restrictivePerms, "VOID_ORDER").allowed).toBe(false);

    const kitchenPerms = {
      canTakeOrders: hasPosPermission("KITCHEN", "canTakeOrders"),
      canVoidOrDiscount: hasPosPermission("KITCHEN", "canVoidOrDiscount"),
    };
    expect(evaluateWaiterPermission(kitchenPerms, "OPEN_TABLE").allowed).toBe(false);
    expect(evaluateWaiterPermission(kitchenPerms, "CLAIM_READY").allowed).toBe(false);
    expect(evaluateWaiterPermission(kitchenPerms, "VOID_SENT_ITEM").allowed).toBe(false);
  });

  it("allows MANAGER and CASHIER to perform privileged voids and derives server order source safely", () => {
    const managerPerms = {
      canTakeOrders: hasPosPermission("MANAGER", "canTakeOrders"),
      canVoidOrDiscount: hasPosPermission("MANAGER", "canVoidOrDiscount"),
    };
    expect(evaluateWaiterPermission(managerPerms, "VOID_SENT_ITEM").allowed).toBe(true);
    expect(evaluateWaiterPermission(managerPerms, "VOID_ORDER").allowed).toBe(true);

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

  it("formats elapsed timer consistently in seconds, minutes, and hours", () => {
    const baseMs = Date.parse("2026-12-09T12:00:00.000Z");
    expect(formatWaiterTimer("2026-12-09T11:59:20.000Z", baseMs)).toBe("40s");
    expect(formatWaiterTimer("2026-12-09T11:46:00.000Z", baseMs)).toBe("14m");
    expect(formatWaiterTimer("2026-12-09T10:35:00.000Z", baseMs)).toBe("1h 25m");
    expect(formatWaiterTimer(null, baseMs)).toBe("0m");
  });
});
