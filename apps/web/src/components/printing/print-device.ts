"use client";

import { useSyncExternalStore } from "react";

/** Identity a USB printer keeps between visits; the browser remembers its permission. */
export interface UsbPrinterRef {
  vendorId: number;
  productId: number;
  serialNumber: string | null;
}

export interface PrintDeviceConfig {
  deviceId: string;
  /** Printers connected to this device: it prints their tickets and leaves the rest alone. */
  printerIds: string[];
  usbByPrinter: Record<string, UsbPrinterRef>;
}

const STORAGE_KEY = "dolphin_print_device";
const CHANGE_EVENT = "dolphin:print-device";
const EMPTY: PrintDeviceConfig = { deviceId: "", printerIds: [], usbByPrinter: {} };

let cachedRaw: string | null = null;
let cached: PrintDeviceConfig = EMPTY;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Anything unreadable counts as a device that prints nothing. */
export function parsePrintDeviceConfig(raw: string | null): PrintDeviceConfig {
  let parsed: unknown = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }
  if (!isRecord(parsed)) return EMPTY;
  const usbByPrinter: Record<string, UsbPrinterRef> = {};
  for (const [printerId, ref] of Object.entries(isRecord(parsed.usbByPrinter) ? parsed.usbByPrinter : {})) {
    if (!isRecord(ref) || typeof ref.vendorId !== "number" || typeof ref.productId !== "number") {
      continue;
    }
    usbByPrinter[printerId] = {
      vendorId: ref.vendorId,
      productId: ref.productId,
      serialNumber: typeof ref.serialNumber === "string" ? ref.serialNumber : null,
    };
  }
  return {
    deviceId: typeof parsed.deviceId === "string" ? parsed.deviceId : "",
    printerIds: Array.isArray(parsed.printerIds)
      ? parsed.printerIds.filter((id): id is string => typeof id === "string")
      : [],
    usbByPrinter,
  };
}

export function readPrintDevice(): PrintDeviceConfig {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw !== cachedRaw || cached === EMPTY) {
    cachedRaw = raw;
    cached = parsePrintDeviceConfig(raw);
  }
  return cached;
}

function write(next: Omit<PrintDeviceConfig, "deviceId">): void {
  const deviceId = readPrintDevice().deviceId || `web-${crypto.randomUUID().slice(0, 8)}`;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, deviceId }));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function connectPrinterToDevice(printerId: string, usb?: UsbPrinterRef): void {
  const { printerIds, usbByPrinter } = readPrintDevice();
  write({
    printerIds: [...new Set([...printerIds, printerId])],
    usbByPrinter: usb ? { ...usbByPrinter, [printerId]: usb } : usbByPrinter,
  });
}

export function disconnectPrinterFromDevice(printerId: string): void {
  const { printerIds, usbByPrinter } = readPrintDevice();
  write({
    printerIds: printerIds.filter((id) => id !== printerId),
    usbByPrinter: Object.fromEntries(
      Object.entries(usbByPrinter).filter(([id]) => id !== printerId),
    ),
  });
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Prints nothing while rendering on the server, so the first client render matches it. */
export function usePrintDevice(): PrintDeviceConfig {
  return useSyncExternalStore(subscribe, readPrintDevice, () => EMPTY);
}
