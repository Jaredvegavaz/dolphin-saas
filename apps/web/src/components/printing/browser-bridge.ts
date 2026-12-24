"use client";

import { useSyncExternalStore } from "react";
import type { PrinterDriverType, PrinterPaperSize } from "@dolphin/db";
import { formatRawBtIntentUrl, resolveThermalPaperSize } from "@/schemas/printing";

interface UsbEndpointLike {
  direction: "in" | "out";
  endpointNumber: number;
}

interface UsbAlternateInterfaceLike {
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

const DEVICE_ID_STORAGE_KEY = "dolphin_print_device_id";

function getOrCreatePrintDeviceId(): string {
  const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (existing && existing.length >= 2) return existing;
  const generated = `web-${Math.random().toString(36).slice(2, 8)}`;
  window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
  return generated;
}

function subscribeNever(): () => void {
  return () => undefined;
}

/** Empty while rendering on the server, so the first client render matches it. */
export function usePrintDeviceId(): string {
  return useSyncExternalStore(subscribeNever, getOrCreatePrintDeviceId, () => "");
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

async function printViaBrowserFrame(
  payloadText: string,
  paperSize: PrinterPaperSize,
): Promise<void> {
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

async function printViaWebUsb(escposBase64: string | null): Promise<void> {
  if (!escposBase64) {
    throw new Error("Este ticket no se puede imprimir por USB");
  }
  const nav = navigator as NavigatorWithUsb;
  if (!nav.usb) {
    throw new Error("Este navegador no permite imprimir por USB. Usa Chrome o Edge.");
  }

  const devices = await nav.usb.getDevices();
  const device =
    devices[0] ?? (await nav.usb.requestDevice({ filters: [] }));

  await device.open();
  try {
    if (!device.configuration) {
      await device.selectConfiguration(1);
    }
    const iface = device.configuration?.interfaces[0];
    if (!iface) {
      throw new Error("No se encontró interfaz USB en la impresora");
    }
    await device.claimInterface(iface.interfaceNumber);
    const outEp = iface.alternate.endpoints.find((ep) => ep.direction === "out");
    if (!outEp) {
      throw new Error("No encontramos la impresora USB");
    }
    const payload = decodeBase64ToBytes(escposBase64);
    await device.transferOut(outEp.endpointNumber, payload as BufferSource);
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
    return;
  }
  await printViaBrowserFrame(payloadText, paperSize);
}

export async function dispatchPrintJobLocally(input: {
  driverType: PrinterDriverType;
  paperSize: PrinterPaperSize;
  payloadText: string;
  escposBase64: string | null;
}): Promise<void> {
  if (input.driverType === "WEB_USB") {
    await printViaWebUsb(input.escposBase64);
    return;
  }
  if (input.driverType === "RAWBT") {
    await printViaRawBt(input.escposBase64, input.payloadText, input.paperSize);
    return;
  }
  await printViaBrowserFrame(input.payloadText, input.paperSize);
}
