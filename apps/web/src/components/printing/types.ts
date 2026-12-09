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
  routedCategoryIds: string[];
  isActive: boolean;
  createdAt: string;
}

export interface MenuCategoryOption {
  id: string;
  name: string;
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
