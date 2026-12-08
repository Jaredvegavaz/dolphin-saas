import { describe, expect, it } from "vitest";
import {
  calculateAccountTotals,
  calculateBalance,
  splitBillEqual,
  splitBillByItems,
  splitBillCustom,
  validateAccountPayment,
  canCloseAccount,
  canTransitionAccountStatus,
  canCancelRound,
  canVoidAccount,
  resolvePaymentBucket,
  calculateSalesBreakdown,
  calculatePaymentSalesBreakdown,
  calculateCashMovements,
  calculateExpectedCash,
  calculateShiftDiscrepancy,
  validateOpenShift,
  validateCloseShift,
  validateCashMovement,
  formatShiftDiscrepancy,
} from "./index";

describe("splits-and-shifts domain module", () => {
  describe("account totals and bill splitting", () => {
    it("sums active rounds excluding CANCELLED and computes remaining balance ignoring tips", () => {
      const totals = calculateAccountTotals([
        { id: "o1", status: "NEW", totalCents: 15000 },
        { id: "o2", status: "CANCELLED", totalCents: 9000 },
        { id: "o3", status: "READY", totalCents: 25000 },
      ]);
      expect(totals).toEqual({ subtotalCents: 40000, totalCents: 40000, activeRoundsCount: 2 });

      const balance = calculateBalance(40000, [
        { method: "CARD", amountCents: 15000, tipCents: 3000 },
        { method: "CASH", amountCents: 10000, tipCents: 1000 },
      ]);
      expect(balance).toBe(15000);
    });

    it("splits equal shares accurately", () => {
      expect(splitBillEqual(10000, 3)).toEqual([3334, 3333, 3333]);
    });

    it("splits by items and prevents legacy duplicate selectedItemIds double-charge bug", () => {
      const items = [
        { id: "i1", name: "Cecina", totalPriceCents: 18500 },
        { id: "i2", name: "Horchata", totalPriceCents: 4500 },
        { id: "combo-p", name: "Combo 1", totalPriceCents: 0 },
        { id: "combo-c1", name: "Burger", totalPriceCents: 12000, comboParentLineId: "combo-p" },
      ];

      expect(splitBillByItems(items, ["i1", "i2"], [])).toEqual({
        amountCents: 23000,
        selectedItemIds: ["i1", "i2"],
      });

      // Legacy bug fix: duplicate selectedItemIds must throw instead of double-charging
      expect(() => splitBillByItems(items, ["i1", "i1"], [])).toThrow(/duplicado/i);

      // Already paid / missing / empty checks
      expect(() => splitBillByItems(items, ["i1"], ["i1"])).toThrow(/pagados/i);
      expect(() => splitBillByItems(items, ["missing"], [])).toThrow(/no encontrado/i);
      expect(() => splitBillByItems(items, [], [])).toThrow(/al menos un producto/i);

      // Combo atomicity check
      expect(() => splitBillByItems(items, ["combo-c1"], [])).toThrow(/combo padre/i);
      expect(() => splitBillByItems(items, ["combo-p"], [])).toThrow(/componentes del combo/i);
      expect(splitBillByItems(items, ["combo-p", "combo-c1"], []).amountCents).toBe(12000);
    });

    it("validates custom split allocations against balance", () => {
      expect(
        splitBillCustom(10000, [
          { label: "Ana", amountCents: 6000 },
          { label: "Luis", amountCents: 4000 },
        ])
      ).toEqual({
        isValid: true,
        totalAllocatedCents: 10000,
        remainingCents: 0,
        allocations: [
          { label: "Ana", amountCents: 6000 },
          { label: "Luis", amountCents: 4000 },
        ],
      });

      expect(splitBillCustom(10000, [{ amountCents: 8000 }]).isValid).toBe(false);
      expect(splitBillCustom(10000, [{ amountCents: 0 }]).isValid).toBe(false);
      expect(splitBillCustom(10000, []).isValid).toBe(false);
    });

    it("validates account payments, transitions, and role permissions", () => {
      expect(
        validateAccountPayment({
          accountStatus: "OPEN",
          pendingBalanceCents: 15000,
          amountCents: 15000,
          method: "CASH",
          amountReceivedCents: 20000,
          tipCents: 2000,
        })
      ).toEqual({ isValid: true, changeGivenCents: 3000 });

      expect(
        validateAccountPayment({
          accountStatus: "PAID",
          pendingBalanceCents: 0,
          amountCents: 100,
          method: "CARD",
        }).isValid
      ).toBe(false);
      expect(
        validateAccountPayment({
          accountStatus: "OPEN",
          pendingBalanceCents: 1000,
          amountCents: 0,
          method: "CARD",
        }).isValid
      ).toBe(false);
      expect(
        validateAccountPayment({
          accountStatus: "OPEN",
          pendingBalanceCents: 1000,
          amountCents: 1000,
          method: "CARD",
          tipCents: -1,
        }).isValid
      ).toBe(false);
      expect(
        validateAccountPayment({
          accountStatus: "OPEN",
          pendingBalanceCents: 1000,
          amountCents: 1500,
          method: "CARD",
        }).isValid
      ).toBe(false);
      expect(
        validateAccountPayment({
          accountStatus: "OPEN",
          pendingBalanceCents: 1000,
          amountCents: 1000,
          method: "CASH",
          amountReceivedCents: 900,
        }).isValid
      ).toBe(false);

      expect(canCloseAccount(0, [{ status: "DELIVERED" }, { status: "CANCELLED" }])).toBe(true);
      expect(canCloseAccount(10, [{ status: "DELIVERED" }])).toBe(false);
      expect(canCloseAccount(0, [{ status: "PREPARING" }])).toBe(false);

      expect(canTransitionAccountStatus("OPEN", "BILL_REQUESTED")).toBe(true);
      expect(canTransitionAccountStatus("PAID", "OPEN")).toBe(false);
      expect(canTransitionAccountStatus("OPEN", "OPEN")).toBe(true);

      expect(canCancelRound("STAFF", "NEW")).toBe(true);
      expect(canCancelRound("STAFF", "PREPARING")).toBe(false);
      expect(canCancelRound("MANAGER", "DELIVERED")).toBe(true);
      expect(canCancelRound("OWNER", "CANCELLED")).toBe(false);
      expect(canCancelRound("COCINA", "NEW")).toBe(false);
      expect(canVoidAccount("OWNER")).toBe(true);
      expect(canVoidAccount("STAFF")).toBe(false);
    });
  });

  describe("cash shifts & fixed 6-bucket payment reconciliation", () => {
    it("maps all canonical and legacy payment methods without collapsing into transfer", () => {
      expect(resolvePaymentBucket("CASH")).toBe("CASH");
      expect(resolvePaymentBucket("EFECTIVO")).toBe("CASH");
      expect(resolvePaymentBucket("CARD")).toBe("CARD");
      expect(resolvePaymentBucket("TARJETA")).toBe("CARD");
      expect(resolvePaymentBucket("TRANSFER")).toBe("TRANSFER");
      expect(resolvePaymentBucket("TRANSFERENCIA")).toBe("TRANSFER");
      expect(resolvePaymentBucket("WALLET_MP")).toBe("WALLET_MP");
      expect(resolvePaymentBucket("MERCADO_PAGO")).toBe("WALLET_MP");
      expect(resolvePaymentBucket("DELIVERY_PLATFORM_PREPAID")).toBe("DELIVERY_PLATFORM_PREPAID");
      expect(resolvePaymentBucket("UBER_PAY")).toBe("DELIVERY_PLATFORM_PREPAID");
      expect(resolvePaymentBucket("RAPPI_PAY")).toBe("DELIVERY_PLATFORM_PREPAID");
      expect(resolvePaymentBucket("DIDI_PAY")).toBe("DELIVERY_PLATFORM_PREPAID");
      expect(resolvePaymentBucket("DELIVERY_PLATFORM_CASH")).toBe("DELIVERY_PLATFORM_CASH");
      expect(resolvePaymentBucket("DIDI_CASH")).toBe("DELIVERY_PLATFORM_CASH");
      expect(resolvePaymentBucket("RAPPI_CASH")).toBe("DELIVERY_PLATFORM_CASH");
      expect(() => resolvePaymentBucket("BITCOIN")).toThrow(/no reconocido/i);
    });

    it("buckets all 6 payment types separately in sales breakdown and expected cash", () => {
      const breakdown = calculateSalesBreakdown([
        { totalCents: 10000, paymentMethod: "CASH", status: "PAID" },
        { totalCents: 20000, paymentMethod: "CARD", status: "PAID" },
        { totalCents: 15000, paymentMethod: "TRANSFER", status: "PAID" },
        { totalCents: 12000, paymentMethod: "MERCADO_PAGO", status: "PAID" },
        { totalCents: 18000, paymentMethod: "UBER_PAY", status: "PAID" },
        { totalCents: 9000, paymentMethod: "DIDI_CASH", status: "PAID" },
        { totalCents: 5000, paymentMethod: "CASH", status: "CANCELLED" },
      ]);

      expect(breakdown.cashCents).toBe(10000);
      expect(breakdown.cardCents).toBe(20000);
      expect(breakdown.transferCents).toBe(15000); // NOT polluted by MP/Uber/Didi!
      expect(breakdown.walletMpCents).toBe(12000);
      expect(breakdown.deliveryPlatformPrepaidCents).toBe(18000);
      expect(breakdown.deliveryPlatformCashCents).toBe(9000);
      expect(breakdown.totalSalesCents).toBe(84000);

      const expected = calculateExpectedCash({
        initialCashCents: 50000,
        payments: [
          { method: "CASH", amountCents: 10000, tipCents: 1500 },
          { method: "WALLET_MP", amountCents: 12000, tipCents: 1000 },
          { method: "DELIVERY_PLATFORM_PREPAID", amountCents: 18000, tipCents: 0 },
          { method: "DELIVERY_PLATFORM_CASH", amountCents: 9000, tipCents: 0 },
        ],
        movements: [
          { type: "CASH_IN", amountCents: 5000, reason: "Cambio" },
          { type: "CASH_OUT", amountCents: 2000, reason: "Hielo" },
        ],
      });

      // Expected drawer = 50000 + 10000 + 1500 + 5000 - 2000 = 64500
      expect(expected.expectedCashCents).toBe(64500);
      expect(expected.transferCents).toBe(0);
      expect(expected.walletMpCents).toBe(12000);
      expect(expected.walletMpTipsCents).toBe(1000);
      expect(expected.totalTipsCents).toBe(2500);

      const paymentBreakdown = calculatePaymentSalesBreakdown([
        { method: "RAPPI_CASH", amountCents: 5000, tipCents: 500 },
      ]);
      expect(paymentBreakdown.deliveryPlatformCashCents).toBe(5000);
      expect(paymentBreakdown.deliveryPlatformCashTipsCents).toBe(500);
    });

    it("computes shift discrepancy, manager override guard, and shift/movement validations", () => {
      expect(calculateShiftDiscrepancy(50000, 50000, 1000)).toEqual({
        differenceCents: 0,
        status: "BALANCED",
        label: "Cuadrado",
        requiresManagerOverride: false,
      });
      expect(calculateShiftDiscrepancy(50000, 52000, 1000)).toEqual({
        differenceCents: 2000,
        status: "SURPLUS",
        label: "Sobrante",
        requiresManagerOverride: true,
      });
      expect(calculateShiftDiscrepancy(50000, 48000, 2000)).toEqual({
        differenceCents: -2000,
        status: "SHORTAGE",
        label: "Faltante",
        requiresManagerOverride: false,
      });

      expect(formatShiftDiscrepancy(0)).toContain("Cuadrado");
      expect(formatShiftDiscrepancy(1500)).toContain("+$15.00");
      expect(formatShiftDiscrepancy(-1500)).toContain("-$15.00");

      expect(validateOpenShift({ initialCashCents: 1000, hasExistingOpenShift: false }).isValid).toBe(
        true
      );
      expect(validateOpenShift({ initialCashCents: 1000, hasExistingOpenShift: true }).isValid).toBe(
        false
      );
      expect(validateOpenShift({ initialCashCents: -1, hasExistingOpenShift: false }).isValid).toBe(
        false
      );

      expect(validateCloseShift({ shiftStatus: "OPEN", actualCashCents: 1000 }).isValid).toBe(true);
      expect(
        validateCloseShift({ shiftStatus: "OPEN", actualCashCents: 1000, draftOrdersCount: 2 })
          .isValid
      ).toBe(false);
      expect(validateCloseShift({ shiftStatus: "CLOSED", actualCashCents: 1000 }).isValid).toBe(
        false
      );
      expect(validateCloseShift({ shiftStatus: "OPEN", actualCashCents: -1 }).isValid).toBe(false);

      expect(
        validateCashMovement({ type: "INCOME", amountCents: 500, reason: "Cambio" }).isValid
      ).toBe(true);
      expect(validateCashMovement({ type: "EXPENSE", amountCents: 0, reason: "X" }).isValid).toBe(
        false
      );
      expect(
        validateCashMovement({ type: "EXPENSE", amountCents: 500, reason: "  " }).isValid
      ).toBe(false);
      expect(() =>
        calculateCashMovements([{ type: "INCOME", amountCents: -1, reason: "x" }])
      ).toThrow();
      expect(() =>
        calculateExpectedCash({ initialCashCents: -1, movements: [] })
      ).toThrow();
    });
  });
});
