"use client";

import { Edit3, Printer, Trash2 } from "lucide-react";
import { Badge, Button, EmptyState, GlassPanel, Switch } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { PRINTER_DRIVER_LABELS, type KitchenPrinterItem } from "./types";

export interface PrinterStationsTabProps {
  printers: KitchenPrinterItem[];
  categoryNameMap: ReadonlyMap<string, string>;
  canManagePrinters: boolean;
  isPending: boolean;
  onToggleActive: (printerId: string, nextActive: boolean) => void;
  onTestPrint: (printerId: string) => void;
  onEdit: (printer: KitchenPrinterItem) => void;
  onDelete: (printer: KitchenPrinterItem) => void;
}

export function PrinterStationsTab({
  printers,
  categoryNameMap,
  canManagePrinters,
  isPending,
  onToggleActive,
  onTestPrint,
  onEdit,
  onDelete,
}: PrinterStationsTabProps) {
  if (printers.length === 0) {
    return (
      <EmptyState
        icon={<Printer className="h-6 w-6" aria-hidden="true" />}
        title={esMxMessages.printers.stations.empty}
        description="Agrega estaciones de cocina, barra o caja para imprimir tickets sin servidores locales."
      />
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {printers.map((printer) => (
        <GlassPanel
          key={printer.id}
          plane={1}
          radius="card"
          className="flex flex-col justify-between gap-4 p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {printer.name}
                </span>
                <Badge variant="occupied" size="sm">
                  {printer.useType === "PREPARATION"
                    ? esMxMessages.printers.stations.prepTickets
                    : esMxMessages.printers.stations.cashierTickets}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                <span>{PRINTER_DRIVER_LABELS[printer.driverType]}</span>
                <span>·</span>
                <span>{printer.paperSize === "MM_58" ? "58mm" : "80mm"}</span>
                {printer.openCashDrawer ? (
                  <>
                    <span>·</span>
                    <span>Abre cajón</span>
                  </>
                ) : null}
              </div>
            </div>

            <Switch
              checked={printer.isActive}
              disabled={!canManagePrinters || isPending}
              aria-label={`Activar o desactivar ${printer.name}`}
              onCheckedChange={(next) => onToggleActive(printer.id, next)}
            />
          </div>

          {printer.useType === "PREPARATION" ? (
            <div className="flex flex-wrap gap-1">
              {printer.routedCategoryIds.length === 0 ? (
                <Badge variant="neutral" size="sm">
                  Todas las categorías
                </Badge>
              ) : (
                printer.routedCategoryIds.map((catId) => (
                  <Badge key={catId} variant="neutral" size="sm">
                    {categoryNameMap.get(catId) ?? "Categoría"}
                  </Badge>
                ))
              )}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button
              type="button"
              variant="glass"
              size="sm"
              disabled={isPending}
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
  );
}
