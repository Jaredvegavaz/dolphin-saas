"use client";

import { Printer } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";
import { printTextOnThisDevice } from "@/components/printing/browser-bridge";
import type { SettledSale } from "./CheckoutDialog";
import { formatMxn } from "./types";

/** End of a sale: the change to hand over, the ticket and the way to the next customer. */
export function SettledSaleDialog({
  sale,
  nextLabel,
  onClose,
}: {
  sale: SettledSale | null;
  nextLabel: string;
  onClose: () => void;
}) {
  const receiptText = sale?.receiptText ?? null;
  return (
    <Dialog open={sale !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Cuenta cobrada</DialogTitle>
        </DialogHeader>
        {sale && sale.changeCents > 0 ? (
          <p className="mt-3 flex items-baseline justify-between gap-3">
            <span className="text-base text-[var(--ink-secondary)]">Entrega de cambio</span>
            <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums text-[var(--ink-primary)]">
              {formatMxn(sale.changeCents)}
            </span>
          </p>
        ) : null}
        {receiptText ? (
          <details className="mt-3">
            <summary className="spatial-focus-ring flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] text-sm font-medium text-[var(--accent-primary)]">
              Ver el ticket
            </summary>
            <pre className="max-h-72 overflow-auto rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--ink-primary)]">
              {receiptText}
            </pre>
          </details>
        ) : null}
        <DialogFooter>
          {receiptText ? (
            <Button
              type="button"
              variant="glass"
              onClick={() => void printTextOnThisDevice(receiptText)}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Imprimir
            </Button>
          ) : null}
          <Button type="button" variant="primary" onClick={onClose}>
            {nextLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
