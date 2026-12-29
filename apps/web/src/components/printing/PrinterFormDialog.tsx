"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PrinterDriverType, PrinterPaperSize, PrinterUseType } from "@dolphin/db";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { upsertKitchenPrinterAction } from "@/actions/printing";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import { useActionTransition } from "@/lib/use-action-transition";
import { PRINTER_DRIVER_HELP, PRINTER_DRIVER_LABELS, type KitchenPrinterItem } from "./types";

const { stations, config } = esMxMessages.printers;
const DRIVERS = Object.keys(PRINTER_DRIVER_LABELS) as PrinterDriverType[];

interface PrinterFormDialogProps {
  /** The printer to edit, "new" to add one, or null when closed. */
  printer: KitchenPrinterItem | "new" | null;
  isTesting: boolean;
  onTestPrint: (printerId: string) => void;
  onDelete: (printer: KitchenPrinterItem) => void;
  onClose: () => void;
}

/** Everything about one printer: what it prints, how it connects, a test and its removal. */
export function PrinterFormDialog({ printer, onClose, ...actions }: PrinterFormDialogProps) {
  if (!printer) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{printer === "new" ? stations.new : printer.name}</DialogTitle>
          <DialogDescription>Elige qué imprime y cómo se conecta.</DialogDescription>
        </DialogHeader>
        <PrinterForm printer={printer === "new" ? null : printer} onClose={onClose} {...actions} />
      </DialogContent>
    </Dialog>
  );
}

function PrinterForm({
  printer,
  isTesting,
  onTestPrint,
  onDelete,
  onClose,
}: Omit<PrinterFormDialogProps, "printer"> & { printer: KitchenPrinterItem | null }) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [name, setName] = useState(printer?.name ?? "");
  const [useType, setUseType] = useState<PrinterUseType>(printer?.useType ?? "PREPARATION");
  const [driverType, setDriverType] = useState<PrinterDriverType>(printer?.driverType ?? "BROWSER");
  const [paperSize, setPaperSize] = useState<PrinterPaperSize>(printer?.paperSize ?? "MM_80");
  const [openCashDrawer, setOpenCashDrawer] = useState(printer?.openCashDrawer ?? false);
  const [isActive, setIsActive] = useState(printer?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Ponle un nombre de al menos 2 letras.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await upsertKitchenPrinterAction({
        id: printer?.id,
        name: name.trim(),
        useType,
        driverType,
        paperSize,
        openCashDrawer: useType === "RECEIPT" && openCashDrawer,
        isActive,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(printer ? "Impresora guardada" : "Impresora agregada");
      onClose();
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <FormField label={stations.name} htmlFor="printer-name" required>
        <Input
          id="printer-name"
          value={name}
          disabled={isPending}
          onChange={(event) => setName(event.target.value)}
          placeholder={stations.namePlaceholder}
        />
      </FormField>

      <FormField label="¿Qué imprime?" htmlFor="printer-use-type">
        <Select value={useType} onValueChange={(value) => setUseType(value as PrinterUseType)}>
          <SelectTrigger id="printer-use-type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="PREPARATION">{stations.prepTickets}</SelectItem>
            <SelectItem value="RECEIPT">{stations.cashierTickets}</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      {useType === "PREPARATION" && !printer?.kitchenNames.length ? (
        <p className="-mt-2 text-sm text-[var(--ink-secondary)]">
          Después elígela en una cocina para que reciba sus pedidos.{" "}
          <Link
            href="/app/cocinas"
            className="spatial-focus-ring font-medium text-[var(--accent-secondary)] underline"
          >
            Ir a Cocinas
          </Link>
        </p>
      ) : null}

      <FormField
        label="¿Cómo está conectada?"
        htmlFor="printer-driver"
        hint={PRINTER_DRIVER_HELP[driverType]}
      >
        <Select
          value={driverType}
          onValueChange={(value) => setDriverType(value as PrinterDriverType)}
        >
          <SelectTrigger id="printer-driver">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DRIVERS.map((driver) => (
              <SelectItem key={driver} value={driver}>
                {PRINTER_DRIVER_LABELS[driver]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <MoreOptions
        hint={useType === "RECEIPT" ? "Papel, cajón de dinero y apagarla" : "Papel y apagarla"}
      >
        <FormField label={config.paperWidth} htmlFor="printer-paper">
          <Select
            value={paperSize}
            onValueChange={(value) => setPaperSize(value as PrinterPaperSize)}
          >
            <SelectTrigger id="printer-paper">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MM_80">{config.width80mm}</SelectItem>
              <SelectItem value="MM_58">{config.width58mm}</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        {useType === "RECEIPT" ? (
          <SettingRow
            label={config.openCashDrawer}
            checked={openCashDrawer}
            disabled={isPending}
            onCheckedChange={setOpenCashDrawer}
          />
        ) : null}
        <SettingRow
          label={config.enabled}
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
        {printer ? (
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 self-start text-[var(--status-danger)]"
            onClick={() => onDelete(printer)}
          >
            Eliminar impresora
          </Button>
        ) : null}
      </MoreOptions>

      <FormError message={error} />

      <DialogFooter>
        {printer ? (
          <Button
            type="button"
            variant="glass"
            disabled={isTesting || !printer.isActive}
            onClick={() => onTestPrint(printer.id)}
          >
            Imprimir una prueba
          </Button>
        ) : (
          <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
            {esMxMessages.common.cancel}
          </Button>
        )}
        <Button type="submit" variant="primary" loading={isPending}>
          {esMxMessages.common.save}
        </Button>
      </DialogFooter>
    </form>
  );
}
