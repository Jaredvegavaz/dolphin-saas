"use client";

import { Printer } from "lucide-react";
import { setPrintsReceipts, usePrintDevice } from "@/components/printing/print-device";
import { SettingRow } from "@/components/screen/SettingRow";

/** Whether the ticket comes out by itself on the device in front of the person. */
export function AutoReceiptSetting({
  receiptPrinters,
}: {
  receiptPrinters: readonly { id: string; name: string }[];
}) {
  const device = usePrintDevice();
  const own = receiptPrinters.find((printer) => device.printerIds.includes(printer.id));

  if (own) {
    return (
      <p className="flex items-center gap-2.5 text-sm text-[var(--ink-secondary)]">
        <Printer className="h-5 w-5 shrink-0" aria-hidden="true" />
        Al cobrar en este equipo, el ticket sale solo en {own.name}.
      </p>
    );
  }
  return (
    <SettingRow
      label="Imprimir el ticket al cobrar"
      description="Solo en este equipo: al cobrar una cuenta se abre la ventana para imprimir."
      checked={device.printsReceipts}
      onCheckedChange={setPrintsReceipts}
    />
  );
}
