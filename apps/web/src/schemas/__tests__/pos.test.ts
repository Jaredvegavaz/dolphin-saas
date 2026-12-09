import { describe, expect, it } from "vitest";
import { formatElapsedDuration, formatMxn, parsePesosInputToCents } from "../../components/pos/types";
import {
  addOrderItemSchema,
  computeKitchenLineDeltas,
  computeOrderRefundCaps,
  createFloorSchema,
  createOrderCourseSchema,
  createRefundOrderSchema,
  createTableSchema,
  detectTableMergeCycle,
  fireCourseSchema,
  mergeTablesSchema,
  openOrCreateOrderSchema,
  requestPreBillSchema,
  sendKitchenDeltaSchema,
  settleOrderSchema,
  splitBillSchema,
  transferTableOrderSchema,
  unmergeTableSchema,
  updateOrderContextSchema,
  updateOrderLineSchema,
  updateTableLayoutSchema,
} from "../pos";

describe("POS floor & table schemas", () => {
  it("applies defaults and bounds on createFloorSchema", () => {
    const parsed = createFloorSchema.parse({ name: "  Terraza Norte  " });
    expect(parsed).toEqual({ name: "Terraza Norte", sequence: 10, width: 960, height: 640 });
    expect(createFloorSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(createFloorSchema.safeParse({ name: "Salón", width: 300 }).success).toBe(false);
  });

  it("validates createTableSchema defaults and layout bounds", () => {
    const parsed = createTableSchema.parse({ floorId: "flr_1", name: "Mesa 1", tableNumber: 1 });
    expect(parsed).toMatchObject({
      floorId: "flr_1",
      name: "Mesa 1",
      tableNumber: 1,
      seats: 4,
      posX: 60,
      posY: 60,
      width: 120,
      height: 110,
      shape: "rect",
    });
    expect(createTableSchema.safeParse({ floorId: "flr_1", name: "M", tableNumber: 0 }).success).toBe(false);
    expect(
      createTableSchema.safeParse({ floorId: "flr_1", name: "M", tableNumber: 2, shape: "circle", seats: 8 })
        .success,
    ).toBe(true);
  });

  it("validates updateTableLayoutSchema, unmergeTableSchema and transferTableOrderSchema", () => {
    expect(
      updateTableLayoutSchema.safeParse({ tableId: "tbl_1", posX: 400, posY: 220, seats: 6, name: "VIP 1" })
        .success,
    ).toBe(true);
    expect(updateTableLayoutSchema.safeParse({ tableId: "tbl_1", posX: -1, posY: 10 }).success).toBe(false);
    expect(unmergeTableSchema.safeParse({ tableId: "tbl_1" }).success).toBe(true);
    expect(transferTableOrderSchema.safeParse({ orderId: "ord_1", targetTableId: "tbl_2" }).success).toBe(true);
  });

  it("rejects self-merge in mergeTablesSchema with Spanish message", () => {
    const selfRes = mergeTablesSchema.safeParse({ childTableId: "tbl_1", parentTableId: "tbl_1" });
    expect(selfRes.success).toBe(false);
    if (!selfRes.success) {
      expect(selfRes.error.issues[0]?.message).toBe("No puedes unir una mesa consigo misma");
    }
    expect(mergeTablesSchema.safeParse({ childTableId: "tbl_1", parentTableId: "tbl_2" }).success).toBe(true);
  });
});

describe("POS order & line schemas", () => {
  it("requires non-empty tableId for DINE_IN on openOrCreateOrderSchema", () => {
    expect(openOrCreateOrderSchema.safeParse({ serviceType: "DINE_IN", tableId: null }).success).toBe(false);
    expect(openOrCreateOrderSchema.safeParse({ serviceType: "DINE_IN", tableId: "   " }).success).toBe(false);

    const dineIn = openOrCreateOrderSchema.parse({
      serviceType: "DINE_IN",
      tableId: "tbl_5",
      customerName: "  Sofía  ",
    });
    expect(dineIn.guestCount).toBe(1);
    expect(dineIn.customerName).toBe("Sofía");
    expect(openOrCreateOrderSchema.safeParse({ serviceType: "TAKEOUT", tableId: null }).success).toBe(true);
    expect(openOrCreateOrderSchema.safeParse({ serviceType: "DELIVERY" }).success).toBe(true);
  });

  it("validates updateOrderContextSchema refine for DINE_IN when tableId is provided", () => {
    expect(
      updateOrderContextSchema.safeParse({ orderId: "ord_1", serviceType: "DINE_IN", tableId: null }).success,
    ).toBe(false);
    expect(updateOrderContextSchema.safeParse({ orderId: "ord_1", serviceType: "DINE_IN" }).success).toBe(true);
    expect(
      updateOrderContextSchema.safeParse({
        orderId: "ord_1",
        serviceType: "DINE_IN",
        tableId: "tbl_2",
        hasAllergy: true,
        kitchenNote: "Sin cacahuate",
      }).success,
    ).toBe(true);
  });

  it("validates addOrderItemSchema with modifiers, combos, defaults, and bounds", () => {
    const parsed = addOrderItemSchema.parse({
      orderId: "ord_1",
      menuItemId: "item_combo",
      qty: 2,
      selectedModifiers: [{ groupId: "mg_1", optionId: "mo_1", customText: "Bien dorado" }],
      comboSelections: [{ groupId: "cg_1", comboItemId: "ci_1", menuItemId: "item_taco" }],
    });
    expect(parsed.discountBps).toBe(0);
    expect(parsed.comboSelections[0]?.selectedModifiers).toEqual([]);
    expect(addOrderItemSchema.safeParse({ orderId: "ord_1", menuItemId: "item_1", qty: 0 }).success).toBe(
      false,
    );
    expect(
      addOrderItemSchema.safeParse({ orderId: "ord_1", menuItemId: "item_1", qty: 1, discountBps: 10001 })
        .success,
    ).toBe(false);
  });

  it("validates updateOrderLineSchema and course/kitchen/pre-bill schemas", () => {
    expect(updateOrderLineSchema.safeParse({ orderId: "ord_1", lineId: "ln_1", qty: 0 }).success).toBe(true);
    expect(updateOrderLineSchema.safeParse({ orderId: "ord_1", lineId: "ln_1", qty: -1 }).success).toBe(
      false,
    );
    expect(createOrderCourseSchema.safeParse({ orderId: "ord_1", name: "Postres" }).success).toBe(true);
    expect(fireCourseSchema.safeParse({ orderId: "ord_1", courseId: "crs_1" }).success).toBe(true);
    expect(sendKitchenDeltaSchema.safeParse({ orderId: "ord_1" }).success).toBe(true);
    expect(requestPreBillSchema.safeParse({ orderId: "ord_1" }).success).toBe(true);
  });
});

describe("POS split, checkout & refund schemas", () => {
  it("validates EQUAL, BY_ITEMS and CUSTOM modes of splitBillSchema", () => {
    expect(splitBillSchema.safeParse({ mode: "EQUAL", orderId: "ord_1", parts: 3 }).success).toBe(true);
    expect(splitBillSchema.safeParse({ mode: "EQUAL", orderId: "ord_1", parts: 1 }).success).toBe(false);
    expect(
      splitBillSchema.safeParse({ mode: "BY_ITEMS", orderId: "ord_1", selectedLineIds: ["ln_1"] }).success,
    ).toBe(true);
    expect(splitBillSchema.safeParse({ mode: "BY_ITEMS", orderId: "ord_1", selectedLineIds: [] }).success).toBe(
      false,
    );
    expect(
      splitBillSchema.safeParse({
        mode: "CUSTOM",
        orderId: "ord_1",
        allocations: [{ label: "Persona 1", amountCents: 15000 }, { amountCents: 10000 }],
      }).success,
    ).toBe(true);
    expect(
      splitBillSchema.safeParse({ mode: "CUSTOM", orderId: "ord_1", allocations: [{ amountCents: 15000 }] })
        .success,
    ).toBe(false);
  });

  it("validates settleOrderSchema payments and defaults", () => {
    const parsed = settleOrderSchema.parse({
      orderId: "ord_1",
      payments: [{ paymentMethodId: "pm_cash", amountCents: 20000, tenderedCents: 25000 }],
    });
    expect(parsed.allowPartial).toBe(false);
    expect(parsed.payments[0]?.tipCents).toBe(0);
    expect(settleOrderSchema.safeParse({ orderId: "ord_1", payments: [] }).success).toBe(false);
    expect(
      settleOrderSchema.safeParse({
        orderId: "ord_1",
        payments: [{ paymentMethodId: "pm_card", amountCents: 0 }],
      }).success,
    ).toBe(false);
  });

  it("validates createRefundOrderSchema reason and positive line quantities", () => {
    expect(
      createRefundOrderSchema.safeParse({
        originalOrderId: "ord_1",
        paymentMethodId: "pm_cash",
        reason: "Platillo frío",
        lines: [{ originalLineId: "ln_1", qty: 1 }],
      }).success,
    ).toBe(true);
    expect(
      createRefundOrderSchema.safeParse({
        originalOrderId: "ord_1",
        paymentMethodId: "pm_cash",
        reason: "no",
        lines: [{ originalLineId: "ln_1", qty: 1 }],
      }).success,
    ).toBe(false);
  });
});

describe("POS pure domain-bridge helpers", () => {
  it("detectTableMergeCycle detects self, direct, transitive, and pre-existing cycles", () => {
    const map = new Map<string, string | null>([
      ["A", "B"],
      ["B", "C"],
      ["C", null],
      ["D", null],
    ]);
    expect(detectTableMergeCycle("A", "A", map)).toBe(true);
    expect(detectTableMergeCycle("B", "A", map)).toBe(true);
    expect(detectTableMergeCycle("C", "A", map)).toBe(true);
    expect(detectTableMergeCycle("D", "A", map)).toBe(false);

    const brokenMap = new Map<string, string | null>([
      ["X", "Y"],
      ["Y", "X"],
    ]);
    expect(detectTableMergeCycle("Z", "X", brokenMap)).toBe(true);
  });

  it("computeKitchenLineDeltas computes positive/cancellation deltas and ignores tiny noise", () => {
    const lines = [
      { id: "ln_1", productNameSnapshot: "Taco", qty: 3, modifiersText: "Con piña", kitchenNote: null },
      { id: "ln_2", productNameSnapshot: "Agua", qty: 1, modifiersText: null, kitchenNote: "Sin hielo" },
      { id: "ln_3", productNameSnapshot: "Salsa", qty: 1.00004, modifiersText: null, kitchenNote: null },
    ];
    const sent = new Map<string, number>([
      ["ln_1", 1],
      ["ln_2", 3],
      ["ln_3", 1],
    ]);

    const res = computeKitchenLineDeltas(lines, sent);
    expect(res).toEqual({
      hasDeltas: true,
      deltas: [
        {
          orderLineId: "ln_1",
          productNameSnapshot: "Taco",
          deltaQty: 2,
          isCancellation: false,
          modifiersText: "Con piña",
          note: null,
        },
        {
          orderLineId: "ln_2",
          productNameSnapshot: "Agua",
          deltaQty: -2,
          isCancellation: true,
          modifiersText: null,
          note: "Sin hielo",
        },
      ],
    });
  });

  it("computeKitchenLineDeltas returns hasDeltas false when all deltas are within epsilon", () => {
    const res = computeKitchenLineDeltas(
      [{ id: "ln_1", productNameSnapshot: "Guac", qty: 2.00001, modifiersText: null, kitchenNote: null }],
      new Map([["ln_1", 2]]),
    );
    expect(res).toEqual({ deltas: [], hasDeltas: false });
  });

  it("computeOrderRefundCaps sums negative refund lines and clamps to 0 with 4-decimal rounding", () => {
    const originals = [
      { id: "ln_1", qty: 3 },
      { id: "ln_2", qty: 1.3 },
      { id: "ln_3", qty: 2 },
    ];
    const existingRefunds = [
      { refundedOrderLineId: "ln_1", qty: -1 },
      { refundedOrderLineId: "ln_1", qty: -0.5 },
      { refundedOrderLineId: "ln_2", qty: -1.1 },
      { refundedOrderLineId: "ln_3", qty: -5 },
      { refundedOrderLineId: null, qty: -1 },
    ];
    const caps = computeOrderRefundCaps(originals, existingRefunds);
    expect(caps.get("ln_1")).toBe(1.5);
    expect(caps.get("ln_2")).toBe(0.2);
    expect(caps.get("ln_3")).toBe(0);
  });
});

describe("POS client formatting & pesos parsing utilities", () => {
  it("parsePesosInputToCents parses valid pesos strings and returns 0 on invalid/negative", () => {
    expect(parsePesosInputToCents("185")).toBe(18500);
    expect(parsePesosInputToCents("19.99")).toBe(1999);
    expect(parsePesosInputToCents(" $1,250.5 ")).toBe(125050);
    expect(parsePesosInputToCents(".75")).toBe(75);
    expect(parsePesosInputToCents("1.005")).toBe(101);
    expect(parsePesosInputToCents("")).toBe(0);
    expect(parsePesosInputToCents("-50")).toBe(0);
    expect(parsePesosInputToCents("abc")).toBe(0);
  });

  it("formatMxn and formatElapsedDuration format currency and elapsed durations cleanly", () => {
    const formatted = formatMxn(125050);
    expect(formatted).toContain("1,250.50");
    expect(formatted).toContain("$");

    const base = Date.parse("2026-12-08T20:00:00.000Z");
    expect(formatElapsedDuration("2026-12-08T19:46:00.000Z", base)).toBe("14m");
    expect(formatElapsedDuration("2026-12-08T18:35:00.000Z", base)).toBe("1h 25m");
    expect(formatElapsedDuration("2026-12-08T18:00:00.000Z", base)).toBe("2h");
    expect(formatElapsedDuration("invalid-iso", base)).toBe("0m");
  });
});
