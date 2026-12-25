import { escapeCsvCell } from "../hr/attendance";
import { distributeCents, sumCents, type Cents } from "../money/index";

export interface SalesReportTax {
  taxCategory: string;
  rateBps: number;
  includeBaseAmount: boolean;
  isBaseAffected: boolean;
  sequence: number;
}

export interface SalesReportLineInput {
  subtotalExclCents: Cents;
  taxCents: Cents;
  taxes: readonly SalesReportTax[];
}

export interface SalesReportPaymentInput {
  methodName: string;
  satFormaPagoCode: string;
  amountCents: Cents;
}

export interface SalesReportOrderInput {
  localDate: string;
  localTime: string;
  orderNumber: string;
  isRefund: boolean;
  refundedOrderNumber: string | null;
  serviceLabel: string;
  subtotalExclCents: Cents;
  taxCents: Cents;
  roundingDiffCents: Cents;
  tipCents: Cents;
  totalCents: Cents;
  lines: readonly SalesReportLineInput[];
  payments: readonly SalesReportPaymentInput[];
}

export interface SalesTaxBreakdown {
  salesIva16Cents: Cents;
  iva16Cents: Cents;
  salesIva8Cents: Cents;
  iva8Cents: Cents;
  salesNoIvaCents: Cents;
  iepsCents: Cents;
  otherTaxCents: Cents;
}

export interface SalesReportSummary {
  salesCount: number;
  refundsCount: number;
  subtotalExclCents: Cents;
  taxCents: Cents;
  tipCents: Cents;
  totalCents: Cents;
}

type SalesKey = "salesIva16Cents" | "salesIva8Cents" | "salesNoIvaCents";
type TaxKey = "iva16Cents" | "iva8Cents" | "iepsCents" | "otherTaxCents";

const SALES_KEYS: readonly SalesKey[] = ["salesIva16Cents", "salesIva8Cents", "salesNoIvaCents"];
const TAX_KEYS: readonly TaxKey[] = ["iva16Cents", "iva8Cents", "iepsCents", "otherTaxCents"];

function taxKeyFor(tax: SalesReportTax): TaxKey {
  if (tax.taxCategory === "IEPS") return "iepsCents";
  if (tax.taxCategory === "IVA" && tax.rateBps === 1600) return "iva16Cents";
  if (tax.taxCategory === "IVA" && tax.rateBps === 800) return "iva8Cents";
  return "otherTaxCents";
}

/** Adds `amount` across `keys` by weight; everything goes to `fallback` when no key has weight. */
function addByWeight<K extends keyof SalesTaxBreakdown>(
  target: SalesTaxBreakdown,
  amount: Cents,
  entries: ReadonlyArray<{ key: K; weight: number }>,
  fallback: K,
): void {
  if (amount === 0) return;
  const weighted = entries.filter((entry) => entry.weight > 0);
  if (weighted.length === 0) {
    target[fallback] += amount;
    return;
  }
  const shares = distributeCents(amount, weighted.map((entry) => entry.weight));
  weighted.forEach((entry, idx) => {
    target[entry.key] += shares[idx] ?? 0;
  });
}

/** Relative size of each tax over the line base, including IVA charged on top of IEPS. */
function taxWeights(taxes: readonly SalesReportTax[]): Array<{ key: TaxKey; weight: number }> {
  let cascaded = 0;
  return [...taxes]
    .sort((a, b) => a.sequence - b.sequence)
    .map((tax) => {
      const base = 10_000 + (tax.isBaseAffected ? cascaded : 0);
      const weight = (base * tax.rateBps) / 10_000;
      if (tax.includeBaseAmount) cascaded += weight;
      return { key: taxKeyFor(tax), weight };
    });
}

/**
 * Splits an order by IVA rate. The parts always add up to the order's own subtotal and tax:
 * order-level amounts that are not in any line (coupons, delivery fee) are spread pro rata.
 */
export function computeSalesTaxBreakdown(
  order: Pick<SalesReportOrderInput, "subtotalExclCents" | "taxCents" | "lines">,
): SalesTaxBreakdown {
  const out: SalesTaxBreakdown = {
    salesIva16Cents: 0,
    iva16Cents: 0,
    salesIva8Cents: 0,
    iva8Cents: 0,
    salesNoIvaCents: 0,
    iepsCents: 0,
    otherTaxCents: 0,
  };

  for (const line of order.lines) {
    const weights = taxWeights(line.taxes);
    const has = (key: TaxKey) => weights.some((w) => w.key === key && w.weight > 0);
    const salesKey: SalesKey = has("iva16Cents")
      ? "salesIva16Cents"
      : has("iva8Cents")
        ? "salesIva8Cents"
        : "salesNoIvaCents";
    out[salesKey] += line.subtotalExclCents;
    addByWeight(out, line.taxCents, weights, "otherTaxCents");
  }

  const salesRest = order.subtotalExclCents - sumCents(SALES_KEYS.map((key) => out[key]));
  const taxRest = order.taxCents - sumCents(TAX_KEYS.map((key) => out[key]));
  const toWeights = <K extends keyof SalesTaxBreakdown>(keys: readonly K[]) =>
    keys.map((key) => ({ key, weight: Math.abs(out[key]) }));
  addByWeight(out, salesRest, toWeights(SALES_KEYS), "salesNoIvaCents");
  addByWeight(out, taxRest, toWeights(TAX_KEYS), "otherTaxCents");
  return out;
}

export function summarizeSalesReport(
  orders: readonly SalesReportOrderInput[],
): SalesReportSummary {
  return {
    salesCount: orders.filter((order) => !order.isRefund).length,
    refundsCount: orders.filter((order) => order.isRefund).length,
    subtotalExclCents: sumCents(orders.map((order) => order.subtotalExclCents)),
    taxCents: sumCents(orders.map((order) => order.taxCents)),
    tipCents: sumCents(orders.map((order) => order.tipCents)),
    totalCents: sumCents(orders.map((order) => order.totalCents)),
  };
}

export const SALES_REPORT_CSV_HEADERS = [
  "fecha",
  "hora",
  "ticket",
  "tipo",
  "ticket_original",
  "servicio",
  "venta_con_iva_16",
  "iva_16",
  "venta_con_iva_8",
  "iva_8",
  "venta_sin_iva",
  "ieps",
  "otros_impuestos",
  "redondeo",
  "total_sin_propina",
  "propina",
  "total_cobrado",
  "forma_pago_sat",
  "pagos",
] as const;

function pesos(cents: Cents): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const FORMA_PAGO_LABELS: Record<string, string> = {
  "01": "Efectivo",
  "02": "Cheque nominativo",
  "03": "Transferencia electrónica",
  "04": "Tarjeta de crédito",
  "05": "Monedero electrónico",
  "06": "Dinero electrónico",
  "08": "Vales de despensa",
  "28": "Tarjeta de débito",
  "29": "Tarjeta de servicios",
  "31": "Intermediario pagos",
  "99": "Por definir",
};

/**
 * SAT payment form that covers the largest part of the ticket. The label keeps
 * spreadsheets from reading the code as a number and dropping its leading zero.
 */
function mainPaymentForm(payments: readonly SalesReportPaymentInput[]): string {
  const totals = new Map<string, number>();
  for (const payment of payments) {
    const code = payment.satFormaPagoCode.trim();
    totals.set(code, (totals.get(code) ?? 0) + Math.abs(payment.amountCents));
  }
  const code = [...totals].sort((a, b) => b[1] - a[1])[0]?.[0];
  return code ? `${code} ${FORMA_PAGO_LABELS[code] ?? "Otra"}` : "";
}

/** One row per ticket. Refunds are separate rows with negative amounts. */
export function buildSalesReportCsv(orders: readonly SalesReportOrderInput[]): string {
  const rows = orders.map((order) => {
    const split = computeSalesTaxBreakdown(order);
    return [
      order.localDate,
      order.localTime,
      escapeCsvCell(order.orderNumber),
      order.isRefund ? "Devolución" : "Venta",
      escapeCsvCell(order.refundedOrderNumber),
      escapeCsvCell(order.serviceLabel),
      pesos(split.salesIva16Cents),
      pesos(split.iva16Cents),
      pesos(split.salesIva8Cents),
      pesos(split.iva8Cents),
      pesos(split.salesNoIvaCents),
      pesos(split.iepsCents),
      pesos(split.otherTaxCents),
      pesos(order.roundingDiffCents),
      pesos(order.totalCents - order.tipCents),
      pesos(order.tipCents),
      pesos(order.totalCents),
      escapeCsvCell(mainPaymentForm(order.payments)),
      escapeCsvCell(
        order.payments.map((p) => `${p.methodName} ${pesos(p.amountCents)}`).join(" + "),
      ),
    ].join(",");
  });
  // The BOM lets Excel read accents correctly.
  return `\uFEFF${[SALES_REPORT_CSV_HEADERS.join(","), ...rows].join("\r\n")}\r\n`;
}
