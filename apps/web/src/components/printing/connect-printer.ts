"use client";

import { toast } from "@dolphin/ui";
import { chooseUsbPrinter } from "./browser-bridge";
import { connectPrinterToDevice, disconnectPrinterFromDevice } from "./print-device";
import type { KitchenPrinterItem } from "./types";

export type ConnectablePrinter = Pick<KitchenPrinterItem, "id" | "name" | "driverType">;

/** Turns this device into the one that prints a printer's tickets, or stops it. */
export async function setPrinterConnected(
  printer: ConnectablePrinter,
  connected: boolean,
): Promise<void> {
  if (!connected) {
    disconnectPrinterFromDevice(printer.id);
    return;
  }
  try {
    const usb = printer.driverType === "WEB_USB" ? await chooseUsbPrinter() : undefined;
    connectPrinterToDevice(printer.id, usb);
    toast.success(`Este equipo ya imprime los tickets de ${printer.name}`);
  } catch (error) {
    // Closing the browser's window without choosing is not a failure.
    if (error instanceof DOMException && error.name === "NotFoundError") return;
    toast.error(error instanceof Error ? error.message : "No pudimos conectar la impresora");
  }
}
