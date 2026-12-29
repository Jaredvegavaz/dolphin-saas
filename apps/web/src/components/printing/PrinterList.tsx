"use client";

import { ChevronRight, Printer } from "lucide-react";
import { Button, EmptyState, GlassPanel, Switch } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { setPrinterConnected } from "./connect-printer";
import { usePrintDevice } from "./print-device";
import { usePrintStatus } from "./print-status";
import type { KitchenPrinterItem } from "./types";

interface PrinterListProps {
  printers: KitchenPrinterItem[];
  canManagePrinters: boolean;
  isPending: boolean;
  onTestPrint: (printerId: string) => void;
  onOpen: (printer: KitchenPrinterItem) => void;
}

function describeUse(printer: KitchenPrinterItem): string {
  if (!printer.isActive) return "Apagada";
  if (printer.useType === "RECEIPT") return esMxMessages.printers.stations.cashierTickets;
  return printer.kitchenNames.length > 0
    ? `Pedidos de ${printer.kitchenNames.join(", ")}`
    : "Ninguna cocina la usa todavía";
}

/** Each printer with the only thing that has to be right: whether this device prints on it. */
export function PrinterList({
  printers,
  canManagePrinters,
  isPending,
  onTestPrint,
  onOpen,
}: PrinterListProps) {
  const device = usePrintDevice();
  const status = usePrintStatus();
  const lateByName = new Map(status?.late.map(({ printerName, count }) => [printerName, count]));
  const connected = printers.filter((printer) => device.printerIds.includes(printer.id));
  const sharesDefaultPrinter =
    connected.filter((printer) => printer.driverType === "BROWSER").length > 1;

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
      <p className="text-sm text-[var(--ink-secondary)]">
        {connected.length > 0
          ? "Este equipo está imprimiendo. Déjalo prendido y con Dolphin abierto durante el servicio."
          : "Enciende las que están conectadas a este equipo."}
        {lateByName.size > 0
          ? " Hay tickets sin imprimir: revisa que la impresora tenga papel y que su equipo esté prendido."
          : ""}
      </p>

      {sharesDefaultPrinter ? (
        <p
          role="status"
          className="rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-4 py-3 text-sm text-[var(--ink-primary)]"
        >
          Esta computadora manda todo a su impresora predeterminada, así que esos tickets saldrán
          juntos. Conéctalas por cable USB o deja cada una en un equipo distinto.
        </p>
      ) : null}

      <GlassPanel plane={1} radius="card" className="overflow-hidden">
        <ul
          aria-label={esMxMessages.printers.title}
          className="divide-y divide-[var(--border-subtle)]"
        >
          {printers.map((printer) => {
            const late = lateByName.get(printer.name) ?? 0;
            const text = (
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {printer.name}
                </span>
                {late > 0 ? (
                  <span className="text-xs font-medium text-[var(--status-danger)]">
                    {late === 1 ? "1 ticket sin imprimir" : `${late} tickets sin imprimir`}
                  </span>
                ) : (
                  <span className="text-xs text-[var(--ink-secondary)]">
                    {describeUse(printer)}
                  </span>
                )}
              </span>
            );
            return (
              <li key={printer.id}>
                <div role="group" aria-label={printer.name} className="flex items-stretch">
                  {canManagePrinters ? (
                    <button
                      type="button"
                      onClick={() => onOpen(printer)}
                      className="spatial-focus-ring flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--surface-subtle)]"
                    >
                      {text}
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2.5">
                      {text}
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        disabled={isPending || !printer.isActive}
                        onClick={() => onTestPrint(printer.id)}
                      >
                        Probar
                      </Button>
                    </div>
                  )}
                  <label className="flex cursor-pointer items-center gap-3 border-l border-[var(--border-subtle)] px-4">
                    <span className="hidden text-sm text-[var(--ink-secondary)] sm:inline">
                      Imprime en este equipo
                    </span>
                    <Switch
                      checked={device.printerIds.includes(printer.id)}
                      disabled={!printer.isActive}
                      aria-label="Imprimir desde este equipo"
                      onCheckedChange={(next) => void setPrinterConnected(printer, next)}
                    />
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      </GlassPanel>
    </div>
  );
}
