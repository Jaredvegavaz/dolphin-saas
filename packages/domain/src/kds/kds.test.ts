import { describe, expect, it } from "vitest";
import {
  normalizeKdsText,
  stripNonFoodPhrases,
  hasMedicalAllergy,
  hasAllergyOrRestriction,
  extractAllergyAlerts,
  extractItemCustomizations,
  evaluateAllergyAckGate,
  getEffectivePrepTimeMinutes,
  getItemCompletedQuantity,
  isItemFullyCompleted,
  computeOrderCompletionProgress,
  canBumpKdsOrder,
  computeItemTimerState,
  computeOrderTimerState,
  computeOperationalPriorities,
  computeWhatToCookNow,
  computePendingWorkloadSummary,
  getOrderHistoryLifecycleState,
  getOrderWaiterAndChannel,
  type KdsRuleOrderInput,
} from "./index";

describe("kds domain module", () => {
  it("normalizes text and filters non-food operational phrases", () => {
    expect(normalizeKdsText("  Alérgico a   LÁCTEOS  ")).toBe("alergico a lacteos");
    expect(normalizeKdsText(null)).toBe("");
    expect(stripNonFoodPhrases("mesa no. 4 sin cubiertos")).toBe("mesa 4");
  });

  it("computes prep time targets using explicit metadata, category defaults, and Spanish keywords", () => {
    expect(getEffectivePrepTimeMinutes("Taco al pastor", "Tacos", 12)).toBe(12);
    expect(
      getEffectivePrepTimeMinutes("Mole poblano", "Especialidades", null, {
        categoryTargets: { Especialidades: 18 },
      })
    ).toBe(18);
    expect(getEffectivePrepTimeMinutes("Caldo de res", "Sopas")).toBe(15);
    expect(getEffectivePrepTimeMinutes("Agua de horchata", "Bebidas")).toBe(3);
    expect(getEffectivePrepTimeMinutes("Quesadilla", null)).toBe(6);
    expect(getEffectivePrepTimeMinutes("Arrachera", "Parrilla")).toBe(10);
    expect(getEffectivePrepTimeMinutes("Platillo secreto", "Otros")).toBe(10);
    expect(getEffectivePrepTimeMinutes("Especialidad Secreta de la Casa", "Otros")).toBe(8);
    expect(getEffectivePrepTimeMinutes("", null, null, { defaultMinutes: 9 })).toBe(9);
  });

  it("separates clinical allergies from ordinary customizations and enforces allergy ack gate", () => {
    expect(hasMedicalAllergy("ALERGIA severa al cacahuate")).toBe(true);
    expect(hasAllergyOrRestriction("Celíaco sin gluten")).toBe(true);
    expect(hasMedicalAllergy("sin verdura ni cebolla")).toBe(false);
    expect(hasMedicalAllergy("Mesa No. 4 sin cubiertos")).toBe(false);

    const safeOrder: KdsRuleOrderInput = {
      id: "o-safe",
      orderNumber: 1,
      status: "PREPARING",
      createdAt: "2026-10-14T18:00:00Z",
      items: [
        {
          name: "Tacos",
          quantity: 1,
          completedQuantity: 1,
          isReady: true,
          notes: "sin cebolla",
          selectedModifiers: [{ name: "Con salsa verde" }],
        },
      ],
    };

    expect(extractAllergyAlerts(safeOrder)).toEqual([]);
    expect(extractItemCustomizations(safeOrder.items[0]!)).toEqual([
      "Con salsa verde",
      "sin cebolla",
    ]);
    expect(evaluateAllergyAckGate(safeOrder).allowed).toBe(true);
    expect(canBumpKdsOrder(safeOrder).allowed).toBe(true);

    const allergyOrder: KdsRuleOrderInput = {
      id: "o-allergy",
      orderNumber: 2,
      status: "PREPARING",
      createdAt: "2026-10-14T18:00:00Z",
      allergyAckAt: null,
      notes: "Alergia a nueces",
      items: [
        {
          name: "Ensalada",
          quantity: 1,
          completedQuantity: 1,
          isReady: true,
          notes: "sin crotones",
          selectedModifiers: JSON.stringify([{ name: "Celíaco sin gluten" }]),
        },
      ],
    };

    expect(extractAllergyAlerts(allergyOrder)).toEqual([
      "ALERGIA A NUECES",
      "ENSALADA: CELÍACO SIN GLUTEN",
    ]);
    expect(evaluateAllergyAckGate(allergyOrder).allowed).toBe(false);
    expect(canBumpKdsOrder(allergyOrder).allowed).toBe(false);

    // Once acknowledged, bump is allowed
    expect(
      canBumpKdsOrder({ ...allergyOrder, allergyAckAt: "2026-10-14T18:01:00Z" }).allowed
    ).toBe(true);

    // Incomplete units still block bump even if allergy acked
    expect(
      canBumpKdsOrder({
        ...allergyOrder,
        allergyAckAt: "2026-10-14T18:01:00Z",
        items: [{ name: "Ensalada", quantity: 2, completedQuantity: 1, isReady: false }],
      }).allowed
    ).toBe(false);
  });

  it("computes yellow 65% / red 100% traffic lights excluding completed units", () => {
    expect(computeItemTimerState(380, 10, false).level).toBe("green");
    expect(computeItemTimerState(390, 10, false).level).toBe("yellow"); // 390 / 600 = 0.65
    expect(computeItemTimerState(600, 10, false).level).toBe("red"); // 1.0
    expect(computeItemTimerState(900, 10, true).level).toBe("done");

    const nowMs = 1_700_000_000_000;
    // Caldo (15 min) completed; Quesadilla (6 min) pending at 4 min elapsed -> 4/6 = 66.7% -> yellow
    const timer = computeOrderTimerState(
      {
        createdAt: new Date(nowMs - 4 * 60 * 1000).toISOString(),
        items: [
          { name: "Caldo de res", quantity: 1, prepTimeMinutes: 15, completedQuantity: 1, isReady: true },
          { name: "Quesadilla", quantity: 1, prepTimeMinutes: 6, completedQuantity: 0 },
        ],
      },
      nowMs
    );
    expect(timer.targetMinutes).toBe(6);
    expect(timer.level).toBe("yellow");
    expect(timer.isOverTarget).toBe(false);

    expect(getItemCompletedQuantity({ quantity: 2, completedQuantity: 0, isReady: true })).toBe(2);
    expect(isItemFullyCompleted({ quantity: 2, completedQuantity: 1 })).toBe(false);
    expect(
      computeOrderCompletionProgress({
        items: [{ quantity: 2, completedQuantity: 1 }],
      }).isAllCompleted
    ).toBe(false);
  });

  it("computes explainable queue priorities, workload summary, channels, and lifecycle states", () => {
    const nowMs = 1_700_000_000_000;
    const emptyResult = computeWhatToCookNow([], nowMs);
    expect(emptyResult.priorityOrderId).toBeNull();

    const orders: KdsRuleOrderInput[] = [
      {
        id: "o1",
        orderNumber: 12,
        type: "DELIVERY",
        paymentMethod: "UBER_PAY",
        status: "PREPARING",
        createdAt: new Date(nowMs - 1200 * 1000).toISOString(),
        createdBy: { name: "Milo" },
        items: [{ name: "Arrachera", quantity: 2, completedQuantity: 1, prepTimeMinutes: 8 }],
      },
      {
        id: "o2",
        orderNumber: 13,
        type: "DINE_IN",
        tableNumber: "B3",
        status: "ACCEPTED",
        createdAt: new Date(nowMs - 600 * 1000).toISOString(),
        createdBy: { name: "Ana" },
        items: [{ name: "Tacos", quantity: 1, prepTimeMinutes: 8 }],
      },
    ];

    const priorities = computeOperationalPriorities(orders, nowMs);
    expect(priorities).toHaveLength(2);
    expect(priorities[0]?.orderId).toBe("o1");
    expect(priorities[0]?.reasonLabel).toContain("En preparación");

    const nowCook = computeWhatToCookNow(orders, nowMs);
    expect(nowCook.priorityOrderId).toBe("o1");
    expect(nowCook.isLate).toBe(true);
    expect(nowCook.headline).toContain("Mesa B3");

    const workload = computePendingWorkloadSummary(orders);
    expect(workload.pendingOrdersCount).toBe(2);
    expect(workload.pendingUnitsCount).toBe(2);

    expect(getOrderWaiterAndChannel(orders[0]!).channelBadgeType).toBe("uber");
    expect(getOrderWaiterAndChannel(orders[0]!).canPingWaiter).toBe(false);
    expect(getOrderWaiterAndChannel(orders[1]!).displayTitle).toBe("Mesa B3");
    expect(getOrderWaiterAndChannel(orders[1]!).canPingWaiter).toBe(true);

    expect(getOrderHistoryLifecycleState({ status: "CANCELLED" }).code).toBe("CANCELLED");
    expect(getOrderHistoryLifecycleState({ status: "DELIVERED" }).code).toBe("DELIVERED");
    expect(getOrderHistoryLifecycleState({ status: "PREPARING" }).code).toBe("RECALLED_ACTIVE");
    expect(getOrderHistoryLifecycleState({ status: "READY" }).code).toBe("READY_WAITING");
    expect(
      getOrderHistoryLifecycleState({ status: "READY", claimedAt: "2026-01-01T00:00:00Z" }).code
    ).toBe("WAITER_CLAIMED");
    expect(
      getOrderHistoryLifecycleState({
        status: "READY",
        claimedAt: "2026-01-01T00:00:00Z",
        pickedUpAt: "2026-01-01T00:01:00Z",
      }).code
    ).toBe("PHYSICALLY_PICKED_UP");
  });
});
