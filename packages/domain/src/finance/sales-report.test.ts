import { describe, expect, it } from "vitest";
import {
  SALES_REPORT_CSV_HEADERS,
  buildSalesReportCsv,
  computeSalesTaxBreakdown,
  summarizeSalesReport,
  type SalesReportOrderInput,
  type SalesReportTax,
} from "./sales-report";

const tax = (over: Partial<SalesReportTax>): SalesReportTax => ({
  taxCategory: "IVA",
  rateBps: 1600,
  includeBaseAmount: false,
  isBaseAffected: true,
  sequence: 20,
  ...over,
});
const IVA16 = tax({});
const IVA8 = tax({ rateBps: 800 });
const IVA0 = tax({ rateBps: 0 });
const IEPS265 = tax({
  taxCategory: "IEPS",
  rateBps: 2650,
  includeBaseAmount: true,
  isBaseAffected: false,
  sequence: 10,
});

const sale: SalesReportOrderInput = {
  localDate: "2026-12-01",
  localTime: "14:05",
  orderNumber: "RN-1",
  isRefund: false,
  refundedOrderNumber: null,
  serviceLabel: "Mesa",
  subtotalExclCents: 10000,
  taxCents: 1600,
  roundingDiffCents: 0,
  tipCents: 1000,
  totalCents: 12600,
  lines: [{ subtotalExclCents: 10000, taxCents: 1600, taxes: [IVA16] }],
  payments: [
    { methodName: "Efectivo", satFormaPagoCode: "01", amountCents: 2600 },
    { methodName: "Tarjeta", satFormaPagoCode: "04", amountCents: 10000 },
  ],
};

describe("computeSalesTaxBreakdown", () => {
  it("separates sales by IVA rate", () => {
    expect(
      computeSalesTaxBreakdown({
        subtotalExclCents: 35000,
        taxCents: 2400,
        lines: [
          { subtotalExclCents: 10000, taxCents: 1600, taxes: [IVA16] },
          { subtotalExclCents: 10000, taxCents: 800, taxes: [IVA8] },
          { subtotalExclCents: 15000, taxCents: 0, taxes: [IVA0] },
        ],
      }),
    ).toEqual({
      salesIva16Cents: 10000,
      iva16Cents: 1600,
      salesIva8Cents: 10000,
      iva8Cents: 800,
      salesNoIvaCents: 15000,
      iepsCents: 0,
      otherTaxCents: 0,
    });
  });

  it("charges IVA on top of IEPS", () => {
    // 100.00 + IEPS 26.50 + IVA 16% of 126.50 = 20.24
    const out = computeSalesTaxBreakdown({
      subtotalExclCents: 10000,
      taxCents: 4674,
      lines: [{ subtotalExclCents: 10000, taxCents: 4674, taxes: [IVA16, IEPS265] }],
    });
    expect(out.iepsCents).toBe(2650);
    expect(out.iva16Cents).toBe(2024);
  });

  it("spreads a coupon that is not in the lines and still matches the order", () => {
    const out = computeSalesTaxBreakdown({
      subtotalExclCents: 15000,
      taxCents: 1200,
      lines: [
        { subtotalExclCents: 10000, taxCents: 1600, taxes: [IVA16] },
        { subtotalExclCents: 10000, taxCents: 0, taxes: [IVA0] },
      ],
    });
    expect(out.salesIva16Cents + out.salesIva8Cents + out.salesNoIvaCents).toBe(15000);
    expect(out.iva16Cents).toBe(1200);
  });

  it("does not guess the category of a tax without a snapshot", () => {
    const out = computeSalesTaxBreakdown({
      subtotalExclCents: 1000,
      taxCents: 160,
      lines: [{ subtotalExclCents: 1000, taxCents: 160, taxes: [] }],
    });
    expect(out.otherTaxCents).toBe(160);
  });
});

describe("buildSalesReportCsv", () => {
  const refund: SalesReportOrderInput = {
    ...sale,
    orderNumber: "RN-2",
    isRefund: true,
    refundedOrderNumber: "RN-1",
    subtotalExclCents: -5000,
    taxCents: -800,
    tipCents: 0,
    totalCents: -5800,
    lines: [{ subtotalExclCents: -5000, taxCents: -800, taxes: [IVA16] }],
    payments: [{ methodName: "Efectivo", satFormaPagoCode: "01", amountCents: -5800 }],
  };

  it("writes one row per ticket, with refunds in negative", () => {
    const lines = buildSalesReportCsv([sale, refund]).split("\r\n");
    expect(lines[0]).toBe(`\uFEFF${SALES_REPORT_CSV_HEADERS.join(",")}`);
    expect(lines[1]).toBe(
      "2026-12-01,14:05,RN-1,Venta,,Mesa,100.00,16.00,0.00,0.00,0.00,0.00,0.00,0.00,116.00,10.00,126.00,04 Tarjeta de crédito,Efectivo 26.00 + Tarjeta 100.00",
    );
    expect(lines[2]).toBe(
      "2026-12-01,14:05,RN-2,Devolución,RN-1,Mesa,-50.00,-8.00,0.00,0.00,0.00,0.00,0.00,0.00,-58.00,0.00,-58.00,01 Efectivo,Efectivo -58.00",
    );
  });

  it("neutralizes spreadsheet formulas in payment names", () => {
    const csv = buildSalesReportCsv([
      { ...sale, payments: [{ methodName: "=HYPERLINK(1)", satFormaPagoCode: "01", amountCents: 1 }] },
    ]);
    expect(csv).toContain("'=HYPERLINK(1)");
  });

  it("summarizes net of refunds", () => {
    expect(summarizeSalesReport([sale, refund])).toEqual({
      salesCount: 1,
      refundsCount: 1,
      subtotalExclCents: 5000,
      taxCents: 800,
      tipCents: 1000,
      totalCents: 6800,
    });
  });
});
