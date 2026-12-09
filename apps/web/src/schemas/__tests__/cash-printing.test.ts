import { describe, expect, it } from "vitest";
import { calculateShiftDiscrepancy } from "@dolphin/domain";
import {
  calculateDenominationTotalCents,
  closeCashSessionSchema,
  computeCashSessionSummary,
  createCashMovementSchema,
  createEmptyDenominationCounts,
  mapOrderPaymentsToShiftInputs,
  MXN_DENOMINATIONS,
  normalizeMovementsForShift,
  openCashSessionSchema,
} from "../cash";
import {
  ackPrintJobSchema,
  buildStaleClaimCutoff,
  claimPrintJobsSchema,
  formatRawBtIntentUrl,
  PRINTER_STALE_CLAIM_MS,
  resolveThermalPaperSize,
  upsertKitchenPrinterSchema,
} from "../printing";

describe("cash schemas & 6-bucket reconciliation helpers", () => {
  it("computes MXN denomination totals across all 11 bills and coins", () => {
    expect(MXN_DENOMINATIONS).toHaveLength(11);
    const counts = createEmptyDenominationCounts();
    counts["100000"] = 1; // $1,000
    counts["50000"] = 2; // $1,000
    counts["20000"] = 1; // $200
    counts["5000"] = 3; // $150
    counts["1000"] = 4; // $40
    counts["50"] = 6; // $3.00
    expect(calculateDenominationTotalCents(counts)).toBe(239300);
  });

  it("validates open, movement, and blind close schemas", () => {
    expect(
      openCashSessionSchema.safeParse({
        terminalConfigId: "term_1",
        openingCashCents: 250000,
        openingNotes: "Fondo verificado",
      }).success,
    ).toBe(true);

    expect(
      openCashSessionSchema.safeParse({
        terminalConfigId: "term_1",
        openingCashCents: -100,
      }).success,
    ).toBe(false);

    expect(
      createCashMovementSchema.safeParse({
        sessionId: "ses_1",
        type: "CASH_OUT",
        amountCents: 15000,
        reason: "Compra de hielo",
      }).success,
    ).toBe(true);

    expect(
      createCashMovementSchema.safeParse({
        sessionId: "ses_1",
        type: "CASH_IN",
        amountCents: 0,
        reason: "Cambio",
      }).success,
    ).toBe(false);

    expect(
      closeCashSessionSchema.safeParse({
        sessionId: "ses_1",
        closingCashCents: 304000,
        managerPin: "1234",
      }).success,
    ).toBe(true);

    expect(
      closeCashSessionSchema.safeParse({
        sessionId: "ses_1",
        closingCashCents: 304000,
        managerPin: "12ab",
      }).success,
    ).toBe(false);
  });

  it("matches seeded Casa Marea session math without double-counting tips or failing on negative CASH_OUT", () => {
    const summary = computeCashSessionSummary({
      openingCashCents: 250000,
      payments: [
        {
          orderId: "ord_seed_1",
          orderSubtotalExclCents: 51724,
          orderTaxCents: 8276,
          orderDiscountCents: 0,
          orderTipCents: 9000,
          orderRoundingDiffCents: 0,
          orderTotalCents: 69000,
          bucket: "CASH",
          amountCents: 69000,
          tipCents: 9000,
          isChange: false,
        },
      ],
      movements: [
        {
          id: "mov_1",
          type: "CASH_OUT",
          amountCents: -15000,
          reason: "Compra de hielo en bolsa",
        },
        {
          id: "mov_diff",
          type: "OPENING_DIFF",
          amountCents: 500,
          reason: "Ajuste previo",
        },
      ],
    });

    expect(summary.cashCents).toBe(60000);
    expect(summary.cashTipsCents).toBe(9000);
    expect(summary.expenseMovementsCents).toBe(15000);
    expect(summary.expectedCashCents).toBe(304000);
  });

  it("keeps all 6 payment buckets isolated and handles change rows accurately", () => {
    const mapped = mapOrderPaymentsToShiftInputs([
      {
        orderId: "ord_1",
        orderSubtotalExclCents: 10000,
        orderTaxCents: 0,
        orderDiscountCents: 0,
        orderTipCents: 1500,
        orderRoundingDiffCents: 0,
        orderTotalCents: 10000,
        bucket: "CASH",
        amountCents: 10000,
        tipCents: 1500,
        isChange: false,
      },
      {
        orderId: "ord_2",
        orderSubtotalExclCents: 20000,
        orderTaxCents: 0,
        orderDiscountCents: 0,
        orderTipCents: 0,
        orderRoundingDiffCents: 0,
        orderTotalCents: 20000,
        bucket: "CASH",
        amountCents: 25000,
        tipCents: 0,
        isChange: false,
      },
      {
        orderId: "ord_2",
        orderSubtotalExclCents: 20000,
        orderTaxCents: 0,
        orderDiscountCents: 0,
        orderTipCents: 0,
        orderRoundingDiffCents: 0,
        orderTotalCents: 20000,
        bucket: "CASH",
        amountCents: 5000,
        tipCents: 0,
        isChange: true,
      },
      {
        orderId: "ord_3",
        orderSubtotalExclCents: 18000,
        orderTaxCents: 0,
        orderDiscountCents: 0,
        orderTipCents: 0,
        orderRoundingDiffCents: 0,
        orderTotalCents: 18000,
        bucket: "DELIVERY_PLATFORM_PREPAID",
        amountCents: 18000,
        tipCents: 0,
        isChange: false,
      },
      {
        orderId: "ord_4",
        orderSubtotalExclCents: 12000,
        orderTaxCents: 0,
        orderDiscountCents: 0,
        orderTipCents: 0,
        orderRoundingDiffCents: 0,
        orderTotalCents: 12000,
        bucket: "WALLET_MP",
        amountCents: 12000,
        tipCents: 0,
        isChange: false,
      },
    ]);

    expect(mapped).toHaveLength(5);

    const summary = computeCashSessionSummary({
      openingCashCents: 100000,
      payments: [
        {
          orderId: "ord_1",
          orderSubtotalExclCents: 10000,
          orderTaxCents: 0,
          orderDiscountCents: 0,
          orderTipCents: 1500,
          orderRoundingDiffCents: 0,
          orderTotalCents: 10000,
          bucket: "CASH",
          amountCents: 10000,
          tipCents: 1500,
          isChange: false,
        },
        {
          orderId: "ord_2",
          orderSubtotalExclCents: 20000,
          orderTaxCents: 0,
          orderDiscountCents: 0,
          orderTipCents: 0,
          orderRoundingDiffCents: 0,
          orderTotalCents: 20000,
          bucket: "CASH",
          amountCents: 25000,
          tipCents: 0,
          isChange: false,
        },
        {
          orderId: "ord_2",
          orderSubtotalExclCents: 20000,
          orderTaxCents: 0,
          orderDiscountCents: 0,
          orderTipCents: 0,
          orderRoundingDiffCents: 0,
          orderTotalCents: 20000,
          bucket: "CASH",
          amountCents: 5000,
          tipCents: 0,
          isChange: true,
        },
        {
          orderId: "ord_3",
          orderSubtotalExclCents: 18000,
          orderTaxCents: 0,
          orderDiscountCents: 0,
          orderTipCents: 0,
          orderRoundingDiffCents: 0,
          orderTotalCents: 18000,
          bucket: "DELIVERY_PLATFORM_PREPAID",
          amountCents: 18000,
          tipCents: 0,
          isChange: false,
        },
        {
          orderId: "ord_4",
          orderSubtotalExclCents: 12000,
          orderTaxCents: 0,
          orderDiscountCents: 0,
          orderTipCents: 0,
          orderRoundingDiffCents: 0,
          orderTotalCents: 12000,
          bucket: "WALLET_MP",
          amountCents: 12000,
          tipCents: 0,
          isChange: false,
        },
        {
          orderId: "ord_5",
          orderSubtotalExclCents: 9000,
          orderTaxCents: 0,
          orderDiscountCents: 0,
          orderTipCents: 0,
          orderRoundingDiffCents: 0,
          orderTotalCents: 9000,
          bucket: "DELIVERY_PLATFORM_CASH",
          amountCents: 9000,
          tipCents: 0,
          isChange: false,
        },
      ],
      movements: [],
    });

    expect(summary.cashCents).toBe(30000);
    expect(summary.cashTipsCents).toBe(1500);
    expect(summary.walletMpCents).toBe(12000);
    expect(summary.deliveryPlatformPrepaidCents).toBe(18000);
    expect(summary.deliveryPlatformCashCents).toBe(9000);
    expect(summary.transferCents).toBe(0);
    expect(summary.expectedCashCents).toBe(131500);

    const normalizedMovs = normalizeMovementsForShift([
      { type: "CASH_IN", amountCents: 2000, reason: "Fondo" },
      { type: "CLOSING_DIFF", amountCents: -500, reason: "Faltante" },
    ]);
    expect(normalizedMovs).toHaveLength(1);

    expect(
      calculateShiftDiscrepancy(131500, 120000, 10000).requiresManagerOverride,
    ).toBe(true);
    expect(
      calculateShiftDiscrepancy(131500, 125000, 10000).requiresManagerOverride,
    ).toBe(false);
  });
});

describe("printing schemas & 2-phase bridge helpers", () => {
  it("validates printer CRUD, claim, and ack payloads", () => {
    expect(
      upsertKitchenPrinterSchema.safeParse({
        name: "Cocina Caliente",
        useType: "PREPARATION",
        driverType: "BROWSER",
        paperSize: "MM_80",
        openCashDrawer: false,
        routedCategoryIds: ["cat_1", "cat_2"],
        isActive: true,
      }).success,
    ).toBe(true);

    expect(
      claimPrintJobsSchema.safeParse({
        deviceId: "caja-chrome-01",
        limit: 10,
      }).success,
    ).toBe(true);

    expect(
      claimPrintJobsSchema.safeParse({
        deviceId: "x",
      }).success,
    ).toBe(false);

    expect(
      ackPrintJobSchema.safeParse({
        status: "PRINTED",
        deviceId: "caja-chrome-01",
      }).success,
    ).toBe(true);

    expect(
      ackPrintJobSchema.safeParse({
        status: "FAILED",
      }).success,
    ).toBe(false);

    expect(
      ackPrintJobSchema.safeParse({
        status: "FAILED",
        errorMessage: "Dispositivo WebUSB desconectado",
      }).success,
    ).toBe(true);
  });

  it("computes 60s stale claim cutoff, paper widths, and RawBT intent URLs", () => {
    const now = new Date("2026-12-08T21:00:00.000Z");
    const cutoff = buildStaleClaimCutoff(now);
    expect(now.getTime() - cutoff.getTime()).toBe(PRINTER_STALE_CLAIM_MS);

    expect(resolveThermalPaperSize("MM_58")).toBe("58mm");
    expect(resolveThermalPaperSize("MM_80")).toBe("80mm");
    expect(formatRawBtIntentUrl(" G0B= ")).toBe(
      "intent:base64,G0B=#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;",
    );
  });
});
