import {
  createTicketWriter,
  formatMxnCents,
  formatTicketDateTime,
  resolveColumnWidth,
  resolvePaperSize,
  type FormattedTicketResult,
  type PaperInput,
} from "./format";

export interface CustomerReceiptModifier {
  name: string;
  priceExtraCents?: number;
  priceDelta?: number;
}

export interface CustomerReceiptItem {
  quantity: number;
  name: string;
  unitPriceCents: number;
  totalPriceCents: number;
  selectedModifiers?: readonly CustomerReceiptModifier[];
  notes?: string | null;
}

export interface CustomerPaymentReceipt {
  methodLabel: string;
  amountCents: number;
  tipCents?: number;
  amountReceivedCents?: number | null;
  changeGivenCents?: number | null;
  cardLast4?: string | null;
}

export interface ReceiptTaxLine {
  label: string;
  amountCents: number;
}

export interface CfdiSelfInvoiceSlot {
  ticketCode: string;
  portalUrl?: string | null;
  orderNumber?: string | null;
  instructions?: string | null;
  qrPayload?: string | null;
}

export interface CustomerReceiptData {
  businessName: string;
  rfc?: string | null;
  address?: string | null;
  phone?: string | null;
  headerText?: string | null;
  footerText?: string | null;
  guaranteeText?: string | null;
  folio: number | string;
  orderNumber?: string | null;
  tableNumber?: string | null;
  customerName?: string | null;
  orderType?: "DINE_IN" | "PICKUP" | "DELIVERY" | string;
  createdAt: Date | string;
  timeZone?: string;
  isPreBill?: boolean;
  tipPresetBps?: readonly number[];
  items: readonly CustomerReceiptItem[];
  subtotalCents: number;
  discountCents?: number;
  serviceFeeCents?: number;
  deliveryFeeCents?: number;
  roundingDiffCents?: number;
  taxBreakdown?: readonly ReceiptTaxLine[];
  totalCents: number;
  payments?: readonly CustomerPaymentReceipt[];
  cfdiSelfInvoice?: CfdiSelfInvoiceSlot | null;
}

export function buildCustomerReceipt(
  data: CustomerReceiptData,
  paper: PaperInput = "58mm"
): FormattedTicketResult {
  const paperWidth = resolvePaperSize(paper);
  const width = resolveColumnWidth(paperWidth);
  const w = createTicketWriter(width);

  w.addWrappedCenter(data.businessName);
  if (data.rfc) w.addCenter(`RFC: ${data.rfc}`);
  if (data.address) w.addWrappedCenter(data.address.toUpperCase());
  if (data.phone) w.addCenter(`Tel: ${data.phone}`);
  if (data.headerText) w.addWrappedCenter(data.headerText);

  w.addDivider("-");

  const { date, time } = formatTicketDateTime(data.createdAt, data.timeZone);
  w.addCenter(`${date} - ${time}`);

  let orderTypeLabel = "CONSUMO";
  if (data.orderType === "PICKUP") orderTypeLabel = "PARA LLEVAR";
  if (data.orderType === "DELIVERY") orderTypeLabel = "A DOMICILIO";
  if (data.isPreBill) orderTypeLabel = "PRE-CUENTA";

  if (data.tableNumber) {
    w.addCenter(`${data.tableNumber.toUpperCase()} - ${orderTypeLabel}`);
  } else {
    w.addCenter(`#${data.folio} - ${orderTypeLabel}`);
  }

  const refLabel = data.orderNumber || `ORD-${String(data.folio).padStart(4, "0")}`;
  w.addCenter(refLabel);

  if (data.isPreBill) {
    w.addCenter("*** PRE-CUENTA ***");
    w.addCenter("NO VALIDO COMO COMPROBANTE FISCAL");
  }

  w.addDivider("-");

  if (data.customerName) w.addWrappedCenter(`Cliente: ${data.customerName}`);
  if (data.tableNumber && !data.isPreBill) w.addCenter(`Mesa: ${data.tableNumber}`);
  if (data.phone && data.orderType === "DELIVERY") w.addCenter(`Tel: ${data.phone}`);
  if (data.address && data.orderType === "DELIVERY") w.addWrappedCenter(data.address.toUpperCase());

  w.addDivider("-");

  for (const item of data.items) {
    w.addKeyValue(`${item.quantity}x ${item.name}`, formatMxnCents(item.totalPriceCents));
    w.addKeyValue(`  ${item.quantity} UNIDAD(ES)`, formatMxnCents(item.unitPriceCents));

    for (const mod of item.selectedModifiers ?? []) {
      const extra = mod.priceExtraCents ?? mod.priceDelta ?? 0;
      if (extra > 0) {
        w.addKeyValue(`  + ${mod.name}`, `+${formatMxnCents(extra)}`);
      } else {
        w.addWrappedLeft(mod.name, "  + ");
      }
    }

    if (item.notes) {
      w.addWrappedLeft(item.notes, "  * NOTA: ");
    }
  }

  w.addDivider("-");

  w.addKeyValue("SUBTOTAL", formatMxnCents(data.subtotalCents));
  if (data.discountCents && data.discountCents !== 0) {
    w.addKeyValue("DESCUENTO", formatMxnCents(-Math.abs(data.discountCents)));
  }
  if (data.serviceFeeCents && data.serviceFeeCents > 0) {
    w.addKeyValue("CARGO SERVICIO", formatMxnCents(data.serviceFeeCents));
  }
  if (data.deliveryFeeCents && data.deliveryFeeCents > 0) {
    w.addKeyValue("ENVIO", formatMxnCents(data.deliveryFeeCents));
  }
  for (const tax of data.taxBreakdown ?? []) {
    w.addKeyValue(tax.label, formatMxnCents(tax.amountCents));
  }
  if (data.roundingDiffCents && data.roundingDiffCents !== 0) {
    w.addKeyValue("REDONDEO", formatMxnCents(data.roundingDiffCents, true));
  }
  w.addKeyValue("TOTAL", formatMxnCents(data.totalCents));

  if (data.isPreBill) {
    w.addDivider("-");
    w.addCenter("-- Propina Sugerida (Voluntaria) --");
    const presets = data.tipPresetBps ?? [1000, 1500, 2000];
    for (const bps of presets) {
      const pctLabel = `${Math.round(bps / 100)}% sugerido:`;
      const tipCents = Math.round((data.totalCents * bps) / 10000);
      w.addKeyValue(pctLabel, formatMxnCents(tipCents));
    }
  }

  w.addDivider("-");

  const payments = data.payments ?? [];
  const isPaid = payments.length > 0 && !data.isPreBill;
  w.addLine(`ESTADO DE PAGO: ${isPaid ? "PAGADO" : "PENDIENTE"}`);

  if (payments.length > 0) {
    const totalPaid = payments.reduce((sum, p) => sum + p.amountCents, 0);
    w.addKeyValue("TOTAL PAGADO:", formatMxnCents(totalPaid));
    for (const p of payments) {
      const label = p.cardLast4 ? `${p.methodLabel} (*${p.cardLast4})` : p.methodLabel;
      w.addKeyValue(`Metodo: ${label}`, formatMxnCents(p.amountCents));
      if (p.tipCents && p.tipCents > 0) {
        w.addKeyValue("  Propina voluntaria:", formatMxnCents(p.tipCents));
      }
      if (p.amountReceivedCents !== undefined && p.amountReceivedCents !== null) {
        w.addKeyValue("  Efectivo recibido:", formatMxnCents(p.amountReceivedCents));
      }
      if (p.changeGivenCents !== undefined && p.changeGivenCents !== null && p.changeGivenCents > 0) {
        w.addKeyValue("  Cambio entregado:", formatMxnCents(p.changeGivenCents));
      }
    }
  } else {
    w.addLine("PENDIENTE DE COBRO");
  }

  let qrCodePayload: string | undefined;
  if (data.cfdiSelfInvoice && !data.isPreBill) {
    w.addDivider("-");
    w.addCenter("-- AUTOFACTURACION CFDI --");
    w.addCenter(`Codigo: ${data.cfdiSelfInvoice.ticketCode}`);
    if (data.cfdiSelfInvoice.orderNumber) {
      w.addCenter(`Referencia: ${data.cfdiSelfInvoice.orderNumber}`);
    }
    if (data.cfdiSelfInvoice.portalUrl) {
      w.addWrappedCenter(data.cfdiSelfInvoice.portalUrl);
    }
    if (data.cfdiSelfInvoice.instructions) {
      w.addWrappedCenter(data.cfdiSelfInvoice.instructions);
    }
    qrCodePayload =
      data.cfdiSelfInvoice.qrPayload ??
      data.cfdiSelfInvoice.portalUrl ??
      data.cfdiSelfInvoice.ticketCode;
  }

  if (data.guaranteeText) {
    w.addDivider("-");
    w.addWrappedCenter(data.guaranteeText);
  }

  if (data.footerText) {
    w.addDivider("-");
    w.addWrappedCenter(data.footerText);
  }

  return {
    text: w.lines.join("\n"),
    lines: w.lines,
    width,
    paperWidth,
    ...(qrCodePayload ? { qrCodePayload } : {}),
  };
}
