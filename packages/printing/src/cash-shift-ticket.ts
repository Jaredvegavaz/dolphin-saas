import {
  createTicketWriter,
  formatMxnCents,
  formatTicketDateTime,
  resolveColumnWidth,
  resolvePaperSize,
  type FormattedTicketResult,
  type PaperInput,
} from "./format";

export interface CashShiftTicketData {
  businessName: string;
  branchName?: string | null;
  terminalName?: string | null;
  shiftId: string;
  shiftCode?: string | null;
  openedBy: string;
  closedBy?: string | null;
  openedAt: Date | string;
  closedAt?: Date | string | null;
  timeZone?: string;
  initialCashCents: number;
  salesBreakdown: {
    cashCents: number;
    cardCents: number;
    transferCents: number;
    walletMpCents?: number;
    deliveryPlatformPrepaidCents?: number;
    deliveryPlatformCashCents?: number;
    totalSalesCents: number;
  };
  movements: {
    incomeCents: number;
    expenseCents: number;
    netCents: number;
  };
  tips: {
    cashTipsCents: number;
    cardTipsCents: number;
    transferTipsCents: number;
    walletMpTipsCents?: number;
    totalTipsCents: number;
  };
  expectedCashCents: number;
  actualCashCents?: number | null;
  differenceCents?: number | null;
  discrepancyStatus?: "BALANCED" | "SURPLUS" | "SHORTAGE" | string;
  notes?: string | null;
  footerText?: string | null;
}

export function buildCashShiftTicket(
  data: CashShiftTicketData,
  paper: PaperInput = "58mm"
): FormattedTicketResult {
  const paperWidth = resolvePaperSize(paper);
  const width = resolveColumnWidth(paperWidth);
  const w = createTicketWriter(width);

  w.addWrappedCenter(data.businessName);
  if (data.branchName) w.addWrappedCenter(data.branchName);
  if (data.terminalName) w.addWrappedCenter(data.terminalName);
  w.addCenter("*** CORTE DE CAJA / Z ***");
  w.addDivider("=");

  const folio = data.shiftCode ?? data.shiftId.slice(-8).toUpperCase();
  w.addLine(`Folio Turno: ${folio}`);
  w.addLine(`Cajero Apertura: ${data.openedBy}`);
  if (data.closedBy) {
    w.addLine(`Cajero Cierre: ${data.closedBy}`);
  }

  const openDt = formatTicketDateTime(data.openedAt, data.timeZone);
  w.addLine(`Apertura: ${openDt.date} ${openDt.time}`);

  if (data.closedAt) {
    const closeDt = formatTicketDateTime(data.closedAt, data.timeZone);
    w.addLine(`Cierre:   ${closeDt.date} ${closeDt.time}`);
  } else {
    w.addLine("Cierre:   TURNO ACTIVO");
  }

  w.addDivider("-");
  w.addKeyValue("Fondo Inicial:", formatMxnCents(data.initialCashCents));
  w.addDivider("-");

  w.addCenter("-- Desglose de Ventas --");
  w.addKeyValue("Ventas Efectivo:", formatMxnCents(data.salesBreakdown.cashCents));
  w.addKeyValue("Ventas Tarjeta:", formatMxnCents(data.salesBreakdown.cardCents));
  w.addKeyValue("Ventas Transferencia:", formatMxnCents(data.salesBreakdown.transferCents));
  if ((data.salesBreakdown.walletMpCents ?? 0) !== 0) {
    w.addKeyValue("Mercado Pago:", formatMxnCents(data.salesBreakdown.walletMpCents ?? 0));
  }
  if ((data.salesBreakdown.deliveryPlatformPrepaidCents ?? 0) !== 0) {
    w.addKeyValue(
      "Apps Prepago:",
      formatMxnCents(data.salesBreakdown.deliveryPlatformPrepaidCents ?? 0)
    );
  }
  if ((data.salesBreakdown.deliveryPlatformCashCents ?? 0) !== 0) {
    w.addKeyValue(
      "Apps Efectivo:",
      formatMxnCents(data.salesBreakdown.deliveryPlatformCashCents ?? 0)
    );
  }
  w.addDivider("-");
  w.addKeyValue("Venta Total:", formatMxnCents(data.salesBreakdown.totalSalesCents));
  w.addDivider("-");

  w.addCenter("-- Movimientos de Efectivo --");
  w.addKeyValue("Entradas (+):", formatMxnCents(data.movements.incomeCents, true));
  w.addKeyValue("Salidas (-):", formatMxnCents(-Math.abs(data.movements.expenseCents)));
  w.addKeyValue("Neto Movimientos:", formatMxnCents(data.movements.netCents));
  w.addDivider("-");

  w.addCenter("-- Propinas Recibidas --");
  w.addKeyValue("Propinas Efectivo:", formatMxnCents(data.tips.cashTipsCents));
  w.addKeyValue("Propinas Tarjeta:", formatMxnCents(data.tips.cardTipsCents));
  w.addKeyValue("Propinas Transfer:", formatMxnCents(data.tips.transferTipsCents));
  if ((data.tips.walletMpTipsCents ?? 0) !== 0) {
    w.addKeyValue("Propinas Mercado Pago:", formatMxnCents(data.tips.walletMpTipsCents ?? 0));
  }
  w.addKeyValue("Total Propinas:", formatMxnCents(data.tips.totalTipsCents));
  w.addDivider("=");

  w.addCenter("-- ARQUEO FINAL DE CAJA --");
  w.addKeyValue("Esperado en Caja:", formatMxnCents(data.expectedCashCents));

  if (data.actualCashCents !== undefined && data.actualCashCents !== null) {
    w.addKeyValue("Efectivo Contado:", formatMxnCents(data.actualCashCents));

    const diff = data.differenceCents ?? data.actualCashCents - data.expectedCashCents;
    let statusLabel = "Cuadrado";
    if (diff > 0) statusLabel = "Sobrante";
    if (diff < 0) statusLabel = "Faltante";

    w.addKeyValue(`Diferencia (${statusLabel}):`, formatMxnCents(diff, true));
  }

  if (data.notes) {
    w.addDivider("-");
    w.addWrappedLeft(data.notes, "Notas: ");
  }

  w.addDivider("-");
  w.addCenter("--- FIN DEL CORTE ---");
  if (data.footerText) {
    w.addWrappedCenter(data.footerText);
  }

  return {
    text: w.lines.join("\n"),
    lines: w.lines,
    width,
    paperWidth,
  };
}
