"use client";

import type { ReactNode } from "react";
import { MonitorCheck, MonitorOff, Pencil, Printer, Trash2 } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import { Button, EmptyState, Switch, cn } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { setPrinterConnected } from "./connect-printer";
import { usePrintDevice } from "./print-device";
import { usePrintStatus } from "./print-status";
import { PRINTER_DRIVER_SHORT_LABELS, type KitchenPrinterItem } from "./types";

export interface PrinterListProps {
  printers: KitchenPrinterItem[];
  /** When each printer last put a ticket on paper. */
  lastPrintedAt: ReadonlyMap<string, string>;
  timeZone: string;
  canManagePrinters: boolean;
  isPending: boolean;
  onTestPrint: (printerId: string) => void;
  onEdit: (printer: KitchenPrinterItem) => void;
  onDelete: (printer: KitchenPrinterItem) => void;
}

const ROW_CLASS =
  "grid gap-x-5 gap-y-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.4fr)_minmax(0,1fr)_7.5rem_12rem] xl:items-center";

function describeUse(printer: KitchenPrinterItem): string {
  if (printer.useType === "RECEIPT") return esMxMessages.printers.stations.cashierTickets;
  return printer.kitchenNames.length > 0
    ? `Pedidos de ${printer.kitchenNames.join(", ")}`
    : "Ninguna cocina la usa todavía";
}

/** Whether this computer is the one with the printers, then each printer in one line. */
export function PrinterList({
  printers,
  lastPrintedAt,
  timeZone,
  canManagePrinters,
  isPending,
  onTestPrint,
  onEdit,
  onDelete,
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
    <div className="flex flex-col gap-4">
      <DeviceCard connectedCount={connected.length} />

      {sharesDefaultPrinter ? (
        <p
          role="status"
          className="rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-4 py-3 text-sm text-[var(--status-warning)]"
        >
          Esta computadora manda todo a su impresora predeterminada, así que esos tickets saldrán
          juntos. Conéctalas por cable USB o deja cada una en un equipo distinto.
        </p>
      ) : null}

      <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)]">
        <div
          aria-hidden="true"
          className={cn(
            ROW_CLASS,
            "hidden border-b border-[var(--border-subtle)] px-5 py-3 text-sm text-[var(--ink-muted)] xl:grid",
          )}
        >
          <span>Impresora</span>
          <span>Qué imprime</span>
          <span>Conexión</span>
          <span>Último ticket</span>
          <span>En este equipo</span>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {printers.map((printer) => {
            const late = lateByName.get(printer.name) ?? 0;
            const printedAt = lastPrintedAt.get(printer.id);
            return (
              <div
                key={printer.id}
                role="group"
                aria-label={printer.name}
                className={cn(ROW_CLASS, "px-5 py-4", late > 0 && "bg-[var(--status-danger-soft)]")}
              >
                <div>
                  <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                    {printer.name}
                  </h2>
                  {printer.isActive ? null : (
                    <p className="text-sm text-[var(--ink-muted)]">Apagada</p>
                  )}
                </div>
                <Cell>{describeUse(printer)}</Cell>
                <Cell>
                  {PRINTER_DRIVER_SHORT_LABELS[printer.driverType]},{" "}
                  {printer.paperSize === "MM_58" ? "58" : "80"}&nbsp;mm
                  {printer.openCashDrawer ? ", abre el cajón" : ""}
                </Cell>
                {late > 0 ? (
                  <p className="text-sm font-medium text-[var(--status-danger)]">
                    {late === 1 ? "1 ticket no ha salido" : `${late} tickets no han salido`}
                  </p>
                ) : (
                  <Cell>
                    {printedAt
                      ? formatDateInTimezone(printedAt, timeZone, {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "Ninguno todavía"}
                  </Cell>
                )}
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <Switch
                    checked={device.printerIds.includes(printer.id)}
                    disabled={!printer.isActive}
                    aria-label="Imprimir desde este equipo"
                    onCheckedChange={(next) => void setPrinterConnected(printer, next)}
                  />
                  <span className="text-sm text-[var(--ink-primary)] xl:hidden">
                    Imprimir desde este equipo
                  </span>
                </label>
                <div className="flex items-center gap-1 xl:justify-end">
                  <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    disabled={isPending || !printer.isActive}
                    onClick={() => onTestPrint(printer.id)}
                  >
                    Probar
                  </Button>
                  {canManagePrinters ? (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${printer.name}`}
                        onClick={() => onEdit(printer)}
                      >
                        <Pencil className="h-5 w-5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Eliminar ${printer.name}`}
                        onClick={() => onDelete(printer)}
                      >
                        <Trash2 className="h-5 w-5" aria-hidden="true" />
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Cell({ children }: { children: ReactNode }) {
  return <p className="text-sm text-[var(--ink-secondary)]">{children}</p>;
}

function DeviceCard({ connectedCount }: { connectedCount: number }) {
  const isPrinting = connectedCount > 0;
  const Icon = isPrinting ? MonitorCheck : MonitorOff;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] px-5 py-4">
      <span
        className={cn(
          "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)]",
          isPrinting
            ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
            : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]",
        )}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
          {isPrinting ? "Este equipo controla las impresoras" : "Este equipo no imprime"}
        </h2>
        <p className="text-sm text-[var(--ink-muted)]">
          {isPrinting
            ? "Déjalo prendido y con Dolphin abierto durante el servicio."
            : "Si las impresoras están conectadas aquí, actívalas en la lista."}
        </p>
      </div>
      {isPrinting ? (
        <p className="flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--status-available)]" aria-hidden="true" />
          {connectedCount === 1 ? "1 conectada" : `${connectedCount} conectadas`}
        </p>
      ) : null}
    </div>
  );
}
