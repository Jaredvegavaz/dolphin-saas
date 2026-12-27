"use client";

import type { PrinterDriverType, PrinterPaperSize } from "@dolphin/db";
import { formatRawBtIntentUrl, resolveThermalPaperSize } from "@/schemas/printing";
import { readPrintDevice, type UsbPrinterRef } from "./print-device";

interface UsbEndpointLike {
  direction: "in" | "out";
  endpointNumber: number;
}

interface UsbAlternateInterfaceLike {
  interfaceClass: number;
  endpoints: UsbEndpointLike[];
}

interface UsbInterfaceLike {
  interfaceNumber: number;
  alternate: UsbAlternateInterfaceLike;
}

interface UsbConfigurationLike {
  interfaces: UsbInterfaceLike[];
}

interface UsbDeviceLike {
  vendorId: number;
  productId: number;
  serialNumber?: string | null;
  configuration: UsbConfigurationLike | null;
  open: () => Promise<void>;
  selectConfiguration: (configurationValue: number) => Promise<void>;
  claimInterface: (interfaceNumber: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<unknown>;
  close: () => Promise<void>;
}

interface NavigatorWithUsb extends Navigator {
  usb?: {
    getDevices: () => Promise<UsbDeviceLike[]>;
    requestDevice: (options: { filters: Array<Record<string, number>> }) => Promise<UsbDeviceLike>;
  };
}

const USB_PRINTER_CLASS = 7;
/** Android opens the printing app per ticket; without a pause the next one replaces it. */
const RAWBT_PAUSE_MS = 1_500;
const USB_UNSUPPORTED = "Este navegador no permite imprimir por USB. Usa Chrome o Edge.";

/** Asks which USB printer to use. Must run from a tap: the browser shows its own window. */
export async function chooseUsbPrinter(): Promise<UsbPrinterRef> {
  const { usb } = navigator as NavigatorWithUsb;
  if (!usb) throw new Error(USB_UNSUPPORTED);
  const device = await usb.requestDevice({ filters: [{ classCode: USB_PRINTER_CLASS }] });
  return {
    vendorId: device.vendorId,
    productId: device.productId,
    serialNumber: device.serialNumber ?? null,
  };
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

const PRINT_SHEET_ID = "dolphin-print-sheet";
/** The print window reads the sheet after `print()` returns, so it stays a while. */
const PRINT_SHEET_MS = 60_000;

/** iPads introduce themselves as a Mac with a touch screen. */
function isAppleTouchDevice(): boolean {
  return (
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/**
 * Safari on iPhone and iPad ignores the hidden frame and prints the whole page,
 * so there the ticket goes in the page and everything else is hidden on paper.
 */
function printViaPage(payloadText: string): void {
  document.getElementById(PRINT_SHEET_ID)?.remove();
  const sheet = document.createElement("div");
  sheet.id = PRINT_SHEET_ID;
  const style = document.createElement("style");
  style.textContent = `
    @media screen { #${PRINT_SHEET_ID} { display: none; } }
    @media print {
      @page { margin: 2mm; }
      html, body { height: auto !important; min-height: 0 !important; background: #fff !important; }
      body > :not(#${PRINT_SHEET_ID}) { display: none !important; }
      #${PRINT_SHEET_ID} pre { margin: 0; color: #000; font: 11px/1.35 ui-monospace, Menlo, monospace; white-space: pre-wrap; }
    }`;
  const paper = document.createElement("pre");
  paper.textContent = payloadText;
  sheet.append(style, paper);
  document.body.append(sheet);
  window.print();
  window.setTimeout(() => sheet.remove(), PRINT_SHEET_MS);
}

async function printViaBrowserFrame(
  payloadText: string,
  paperSize: PrinterPaperSize,
): Promise<void> {
  if (isAppleTouchDevice()) {
    printViaPage(payloadText);
    return;
  }
  const widthMm = resolveThermalPaperSize(paperSize) === "58mm" ? "58mm" : "80mm";
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      throw new Error("No se pudo abrir el marco de impresión del navegador");
    }

    doc.open();
    doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: ${widthMm} auto; margin: 2mm; }
    body { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 1.35; white-space: pre-wrap; }
  </style>
</head>
<body>${escapeHtml(payloadText)}</body>
</html>`);
    doc.close();
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  } finally {
    window.setTimeout(() => {
      iframe.remove();
    }, 1000);
  }
}

async function printViaWebUsb(printerId: string | null, escposBase64: string | null): Promise<void> {
  if (!escposBase64) {
    throw new Error("Este ticket no se puede imprimir por USB");
  }
  const { usb } = navigator as NavigatorWithUsb;
  if (!usb) throw new Error(USB_UNSUPPORTED);

  const ref = printerId ? readPrintDevice().usbByPrinter[printerId] : undefined;
  const device = ref
    ? (await usb.getDevices()).find(
        (candidate) =>
          candidate.vendorId === ref.vendorId &&
          candidate.productId === ref.productId &&
          (candidate.serialNumber ?? null) === ref.serialNumber,
      )
    : undefined;
  if (!device) {
    throw new Error("No encontramos la impresora USB. Revisa el cable y conéctala de nuevo en Impresoras.");
  }

  await device.open();
  try {
    if (!device.configuration) {
      await device.selectConfiguration(1);
    }
    const interfaces = device.configuration?.interfaces ?? [];
    const target =
      interfaces.find((entry) => entry.alternate.interfaceClass === USB_PRINTER_CLASS) ??
      interfaces[0];
    const output = target?.alternate.endpoints.find((endpoint) => endpoint.direction === "out");
    if (!target || !output) {
      throw new Error("Ese aparato USB no parece una impresora de tickets");
    }
    await device.claimInterface(target.interfaceNumber);
    await device.transferOut(output.endpointNumber, decodeBase64ToBytes(escposBase64) as BufferSource);
  } finally {
    await device.close().catch(() => undefined);
  }
}

async function printViaRawBt(
  escposBase64: string | null,
  payloadText: string,
  paperSize: PrinterPaperSize,
): Promise<void> {
  if (!escposBase64) {
    await printViaBrowserFrame(payloadText, paperSize);
    return;
  }
  const isAndroid = /android/i.test(navigator.userAgent);
  if (isAndroid) {
    window.location.href = formatRawBtIntentUrl(escposBase64);
    await new Promise((resolve) => setTimeout(resolve, RAWBT_PAUSE_MS));
    return;
  }
  await printViaBrowserFrame(payloadText, paperSize);
}

/** Prints with whatever printer this device already has installed. */
export function printTextOnThisDevice(
  payloadText: string,
  paperSize: PrinterPaperSize = "MM_80",
): Promise<void> {
  return printViaBrowserFrame(payloadText, paperSize);
}

export async function dispatchPrintJobLocally(input: {
  printerId: string | null;
  driverType: PrinterDriverType;
  paperSize: PrinterPaperSize;
  payloadText: string;
  escposBase64: string | null;
}): Promise<void> {
  if (input.driverType === "WEB_USB") {
    await printViaWebUsb(input.printerId, input.escposBase64);
    return;
  }
  if (input.driverType === "RAWBT") {
    await printViaRawBt(input.escposBase64, input.payloadText, input.paperSize);
    return;
  }
  await printViaBrowserFrame(input.payloadText, input.paperSize);
}
