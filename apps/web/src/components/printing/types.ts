import type {
  PrinterDriverType,
  PrinterPaperSize,
  PrinterUseType,
  PrintJobStatus,
  PrintJobType,
} from "@dolphin/db";

export interface KitchenPrinterItem {
  id: string;
  name: string;
  useType: PrinterUseType;
  driverType: PrinterDriverType;
  paperSize: PrinterPaperSize;
  openCashDrawer: boolean;
  /** Kitchens that print here. */
  kitchenNames: string[];
  isActive: boolean;
  createdAt: string;
}

export interface PrintJobItem {
  id: string;
  printerId: string | null;
  printerName: string;
  printerDriverType: PrinterDriverType;
  printerPaperSize: PrinterPaperSize;
  openCashDrawer: boolean;
  orderId: string | null;
  orderNumber: string | null;
  ticketCode: string | null;
  jobType: PrintJobType;
  status: PrintJobStatus;
  payloadText: string;
  escposBase64: string | null;
  claimedByDevice: string | null;
  claimedAt: string | null;
  printedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export const PRINT_JOB_TYPE_LABELS: Record<PrintJobType, string> = {
  KITCHEN_DELTA: "Pedido a cocina",
  PRE_BILL: "Cuenta",
  CUSTOMER_RECEIPT: "Ticket de cliente",
  SHIFT_CLOSE: "Corte de caja",
};

export const PRINTER_DRIVER_LABELS: Record<PrinterDriverType, string> = {
  BROWSER: "Instalada en la computadora",
  WEB_USB: "Térmica por cable USB",
  RAWBT: "Tableta Android con la app RawBT",
};

/** Short names for the printers table. */
export const PRINTER_DRIVER_SHORT_LABELS: Record<PrinterDriverType, string> = {
  BROWSER: "En la computadora",
  WEB_USB: "Cable USB",
  RAWBT: "Tableta Android",
};

export const PRINTER_DRIVER_HELP: Record<PrinterDriverType, string> = {
  BROWSER:
    "Funciona con cualquier impresora que ya imprima desde esa computadora, por cable o por red. El navegador puede pedir confirmar cada ticket.",
  WEB_USB: "Sale directo, sin preguntar. Necesita Chrome o Edge en la computadora donde está el cable.",
  RAWBT:
    "Para impresoras Bluetooth, USB o de red. Instala la app RawBT en la tableta y elige ahí tu impresora.",
};
