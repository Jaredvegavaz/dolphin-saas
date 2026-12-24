"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
  Switch,
  toast,
} from "@dolphin/ui";
import { upsertKitchenPrinterAction } from "@/actions/printing";
import { esMxMessages } from "@/lib/i18n";
import { PRINTER_DRIVER_LABELS, type KitchenPrinterItem, type MenuCategoryOption } from "./types";

export interface PrinterFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingPrinter: KitchenPrinterItem | null;
  categories: MenuCategoryOption[];
}

export function PrinterFormDialog({
  open,
  onOpenChange,
  editingPrinter,
  categories,
}: PrinterFormDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(editingPrinter?.name ?? "");
  const [useType, setUseType] = useState<"PREPARATION" | "RECEIPT">(
    editingPrinter?.useType ?? "PREPARATION",
  );
  const [driverType, setDriverType] = useState<"BROWSER" | "WEB_USB" | "RAWBT">(
    editingPrinter?.driverType ?? "BROWSER",
  );
  const [paperSize, setPaperSize] = useState<"MM_80" | "MM_58">(
    editingPrinter?.paperSize ?? "MM_80",
  );
  const [openCashDrawer, setOpenCashDrawer] = useState(
    editingPrinter?.openCashDrawer ?? false,
  );
  const [routedCategoryIds, setRoutedCategoryIds] = useState<string[]>(
    editingPrinter?.routedCategoryIds ?? [],
  );
  const [isActive, setIsActive] = useState(editingPrinter?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setName(editingPrinter?.name ?? "");
      setUseType(editingPrinter?.useType ?? "PREPARATION");
      setDriverType(editingPrinter?.driverType ?? "BROWSER");
      setPaperSize(editingPrinter?.paperSize ?? "MM_80");
      setOpenCashDrawer(editingPrinter?.openCashDrawer ?? false);
      setRoutedCategoryIds(editingPrinter?.routedCategoryIds ?? []);
      setIsActive(editingPrinter?.isActive ?? true);
      setError(null);
    }
    onOpenChange(nextOpen);
  }

  function toggleCategory(categoryId: string) {
    setRoutedCategoryIds((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId],
    );
  }

  function handleSubmit() {
    if (name.trim().length < 2) {
      setError("Ingresa un nombre de al menos 2 caracteres");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await upsertKitchenPrinterAction({
        id: editingPrinter?.id,
        name: name.trim(),
        useType,
        driverType,
        paperSize,
        openCashDrawer: useType === "RECEIPT" ? openCashDrawer : false,
        routedCategoryIds: useType === "PREPARATION" ? routedCategoryIds : [],
        isActive,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(
        editingPrinter
          ? "Estación de impresión actualizada"
          : "Estación de impresión creada",
      );
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingPrinter
              ? esMxMessages.printers.stations.edit
              : esMxMessages.printers.stations.new}
          </DialogTitle>
          <DialogDescription>
            Elige qué imprime y cómo se conecta
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col gap-4">
          <FormField
            label={esMxMessages.printers.stations.name}
            htmlFor="printer-name"
            required
          >
            <Input
              id="printer-name"
              value={name}
              disabled={isPending}
              onChange={(e) => setName(e.target.value)}
              placeholder={esMxMessages.printers.stations.namePlaceholder}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Tipo de estación" htmlFor="printer-use-type">
              <Select
                value={useType}
                onValueChange={(v) =>
                  setUseType(v === "RECEIPT" ? "RECEIPT" : "PREPARATION")
                }
              >
                <SelectTrigger id="printer-use-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PREPARATION">
                    {esMxMessages.printers.stations.prepTickets} (Cocina / Barra)
                  </SelectItem>
                  <SelectItem value="RECEIPT">
                    {esMxMessages.printers.stations.cashierTickets} (Cobro / Corte de caja)
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Driver local" htmlFor="printer-driver">
              <Select
                value={driverType}
                onValueChange={(v) =>
                  setDriverType(
                    v === "WEB_USB"
                      ? "WEB_USB"
                      : v === "RAWBT"
                        ? "RAWBT"
                        : "BROWSER",
                  )
                }
              >
                <SelectTrigger id="printer-driver">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BROWSER">{PRINTER_DRIVER_LABELS.BROWSER}</SelectItem>
                  <SelectItem value="WEB_USB">{PRINTER_DRIVER_LABELS.WEB_USB}</SelectItem>
                  <SelectItem value="RAWBT">{PRINTER_DRIVER_LABELS.RAWBT}</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField
            label={esMxMessages.printers.config.paperWidth}
            htmlFor="printer-paper"
          >
            <Select
              value={paperSize}
              onValueChange={(v) => setPaperSize(v === "MM_58" ? "MM_58" : "MM_80")}
            >
              <SelectTrigger id="printer-paper">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MM_80">
                  {esMxMessages.printers.config.width80mm}
                </SelectItem>
                <SelectItem value="MM_58">
                  {esMxMessages.printers.config.width58mm}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          {useType === "RECEIPT" ? (
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-3.5 py-3">
              <span className="text-sm text-[var(--ink-primary)]">
                {esMxMessages.printers.config.openCashDrawer}
              </span>
              <Switch
                checked={openCashDrawer}
                disabled={isPending}
                onCheckedChange={setOpenCashDrawer}
                aria-label={esMxMessages.printers.config.openCashDrawer}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                {esMxMessages.printers.stations.assignedCategories}
              </span>
              {categories.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  No hay categorías activas en el menú todavía.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const active = routedCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={isPending}
                        onClick={() => toggleCategory(cat.id)}
                        className={`spatial-focus-ring min-h-11 cursor-pointer rounded-[var(--radius-pill)] border px-3 text-xs font-medium transition-colors ${
                          active
                            ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
                            : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-secondary)]"
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-3.5 py-3">
            <span className="text-sm text-[var(--ink-primary)]">
              {esMxMessages.printers.config.enabled}
            </span>
            <Switch
              checked={isActive}
              disabled={isPending}
              onCheckedChange={setIsActive}
              aria-label={esMxMessages.printers.config.enabled}
            />
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-danger-soft)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
            >
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="glass"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            {esMxMessages.common.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={isPending}
            onClick={handleSubmit}
          >
            <span>{esMxMessages.common.save}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
