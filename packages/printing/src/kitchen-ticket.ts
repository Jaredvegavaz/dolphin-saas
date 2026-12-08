import {
  createTicketWriter,
  formatTicketDateTime,
  resolveColumnWidth,
  resolvePaperSize,
  type FormattedTicketResult,
  type PaperInput,
} from "./format";

export type KitchenTicketAction = "ADD" | "CANCEL" | "MODIFY";

export interface KitchenTicketItem {
  quantity: number;
  name: string;
  action?: KitchenTicketAction;
  selectedModifiers?: ReadonlyArray<{ name: string }>;
  notes?: string | null;
}

export interface KitchenTicketData {
  businessName?: string | null;
  stationName?: string | null;
  courseName?: string | null;
  ticketKind?: "PREP" | "DELTA" | "RECALL" | "CANCELLATION";
  folio: number | string;
  roundNumber?: number;
  tableNumber?: string | null;
  orderType: "DINE_IN" | "PICKUP" | "DELIVERY" | string;
  waiterName?: string | null;
  createdAt: Date | string;
  timeZone?: string;
  allergyAlerts?: readonly string[];
  notes?: string | null;
  items: readonly KitchenTicketItem[];
  cancelledItems?: readonly KitchenTicketItem[];
  footerText?: string | null;
}

function renderKitchenItemBlock(
  writer: ReturnType<typeof createTicketWriter>,
  item: KitchenTicketItem,
  isCancelled: boolean
): void {
  const prefix = isCancelled ? `[CANCELADO] -${Math.abs(item.quantity)}x` : `${item.quantity}x`;
  writer.addWrappedLeft(`${prefix} ${item.name}`);

  if (item.selectedModifiers && item.selectedModifiers.length > 0) {
    for (const mod of item.selectedModifiers) {
      writer.addWrappedLeft(mod.name, "  > ");
    }
  }

  if (item.notes) {
    writer.addWrappedLeft(item.notes, "  * Nota: ");
  }
}

/**
 * Formats a kitchen preparation / delta ticket (including cancellations and
 * clinical allergy banners). Strictly omits all prices and monetary totals.
 */
export function buildKitchenTicket(
  data: KitchenTicketData,
  paper: PaperInput = "58mm"
): FormattedTicketResult {
  const paperWidth = resolvePaperSize(paper);
  const width = resolveColumnWidth(paperWidth);
  const w = createTicketWriter(width);

  if (data.businessName) {
    w.addWrappedCenter(data.businessName);
  }
  if (data.stationName) {
    w.addCenter(`[ ${data.stationName.toUpperCase()} ]`);
  }

  let bannerTitle = "*** COMANDA DE COCINA ***";
  if (data.ticketKind === "CANCELLATION") {
    bannerTitle = "*** CANCELACION COCINA ***";
  } else if (data.ticketKind === "RECALL") {
    bannerTitle = "*** RELLAMADO COCINA ***";
  } else if (data.ticketKind === "DELTA") {
    bannerTitle = "*** CAMBIOS COCINA ***";
  }
  w.addCenter(bannerTitle);
  w.addDivider("=");

  const allergies = (data.allergyAlerts ?? []).filter((a) => a.trim().length > 0);
  if (allergies.length > 0) {
    w.addDivider("*");
    w.addCenter("!!! ALERTA ALERGIA MEDICA !!!");
    for (const alert of allergies) {
      w.addWrappedCenter(alert.toUpperCase());
    }
    w.addDivider("*");
  }

  let orderTypeLabel = "CONSUMO";
  if (data.orderType === "PICKUP") orderTypeLabel = "PARA LLEVAR";
  if (data.orderType === "DELIVERY") orderTypeLabel = "A DOMICILIO";

  if (data.tableNumber) {
    w.addLine(`Mesa: ${data.tableNumber}`);
  } else {
    w.addLine(`Servicio: ${orderTypeLabel}`);
  }
  if (data.courseName) {
    w.addLine(`Curso: ${data.courseName}`);
  }
  if (data.roundNumber !== undefined) {
    w.addLine(`Ronda #${data.roundNumber}`);
  }
  w.addLine(`Folio: #${data.folio}`);
  if (data.waiterName) {
    w.addLine(`Mesero: ${data.waiterName}`);
  }

  const { date, time } = formatTicketDateTime(data.createdAt, data.timeZone);
  w.addLine(`Fecha: ${date} ${time}`);

  const activeItems = data.items.filter((i) => i.action !== "CANCEL");
  const cancelledItems = [
    ...data.items.filter((i) => i.action === "CANCEL"),
    ...(data.cancelledItems ?? []),
  ];

  if (activeItems.length > 0) {
    w.addDivider("=");
    w.addLine("CANT PLATILLO / MODIFICADORES");
    w.addDivider("-");
    for (const item of activeItems) {
      if (item.action === "MODIFY") {
        w.addLine("[MODIFICADO]");
      }
      renderKitchenItemBlock(w, item, false);
    }
  }

  if (cancelledItems.length > 0) {
    w.addDivider("=");
    w.addCenter("--- CANCELACIONES ---");
    w.addDivider("-");
    for (const item of cancelledItems) {
      renderKitchenItemBlock(w, item, true);
    }
  }

  if (data.notes) {
    w.addDivider("-");
    w.addWrappedLeft(data.notes, "NOTA GENERAL: ");
  }

  w.addDivider("-");
  w.addCenter("--- FIN DE COMANDA ---");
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
