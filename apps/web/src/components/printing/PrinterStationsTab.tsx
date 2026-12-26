"use client";

import { Edit3, Printer, Trash2 } from "lucide-react";
import { Badge, Button, EmptyState, GlassPanel, toast } from "@dolphin/ui";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import { chooseUsbPrinter } from "./browser-bridge";
import {
  connectPrinterToDevice,
  disconnectPrinterFromDevice,
  usePrintDevice,
} from "./print-device";
import { PRINTER_DRIVER_LABELS, type KitchenPrinterItem } from "./types";

export interface PrinterStationsTabProps {
  printers: KitchenPrinterItem[];
  canManagePrinters: boolean;
  isPending: boolean;
  onTestPrint: (printerId: string) => void;
  onEdit: (printer: KitchenPrinterItem) => void;
  onDelete: (printer: KitchenPrinterItem) => void;
}

async function setConnected(printer: KitchenPrinterItem, connected: boolean): Promise<void> {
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

function describeUse(printer: KitchenPrinterItem): string {
  if (printer.useType === "RECEIPT") return esMxMessages.printers.stations.cashierTickets;
  return printer.kitchenNames.length > 0
    ? `Pedidos de ${printer.kitchenNames.join(", ")}`
    : "Pedidos de cocina · ninguna cocina la usa todavía";
}

export function PrinterStationsTab({
  printers,
  canManagePrinters,
  isPending,
  onTestPrint,
  onEdit,
  onDelete,
}: PrinterStationsTabProps) {
  const device = usePrintDevice();
  const sharesDefaultPrinter =
    printers.filter(
      (printer) => printer.driverType === "BROWSER" && device.printerIds.includes(printer.id),
    ).length > 1;

  if (printers.length === 0) {
    return (
      <EmptyState
        icon={<Printer className="h-6 w-6" aria-hidden="true" />}
        title={esMxMessages.printers.stations.empty}
        description="Agrega una por cada impresora: cocina, barra o caja. Si trabajas solo con pantallas, no necesitas ninguna."
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {sharesDefaultPrinter ? (
        <p
          role="status"
          className="rounded-[var(--radius-control)] border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]"
        >
          Esta computadora manda todo a su impresora predeterminada, así que esos tickets saldrán
          juntos. Conéctalas por cable USB o deja cada una en un equipo distinto.
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {printers.map((printer) => (
          <GlassPanel
            role="group"
            aria-label={printer.name}
            key={printer.id}
            plane={1}
            radius="card"
            className="flex flex-col justify-between gap-4 p-4"
          >
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--ink-primary)]">{printer.name}</h2>
                {printer.isActive ? null : <Badge variant="neutral">Apagada</Badge>}
              </div>
              <p className="text-sm text-[var(--ink-secondary)]">{describeUse(printer)}</p>
              <p className="text-xs text-[var(--ink-secondary)]">
                {PRINTER_DRIVER_LABELS[printer.driverType]} · Papel de{" "}
                {printer.paperSize === "MM_58" ? "58" : "80"} mm
                {printer.openCashDrawer ? " · Abre el cajón" : ""}
              </p>
            </div>

            <SettingRow
              label="Imprimir desde este equipo"
              description="Actívalo en la computadora o tableta que tiene esta impresora."
              checked={device.printerIds.includes(printer.id)}
              disabled={!printer.isActive}
              onCheckedChange={(next) => void setConnected(printer, next)}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={isPending || !printer.isActive}
                onClick={() => onTestPrint(printer.id)}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.printers.testTicket.printTest}</span>
              </Button>

              {canManagePrinters ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${printer.name}`}
                    onClick={() => onEdit(printer)}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Eliminar ${printer.name}`}
                    onClick={() => onDelete(printer)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </div>
          </GlassPanel>
        ))}
      </div>
    </div>
  );
}
