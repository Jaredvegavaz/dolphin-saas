"use client";

import { toast } from "@dolphin/ui";
import { printTextOnThisDevice } from "@/components/printing/browser-bridge";
import type { SettledSale } from "./CheckoutDialog";
import { formatMxn } from "./types";

const SETTLED_TOAST_ID = "settled-sale";
const NOTICE_MS = 4_000;
/** Counting the change takes longer than reading a notice. */
const CHANGE_NOTICE_MS = 10_000;
/** Lets the next account and the notice show before the print window covers the screen. */
const PRINT_DELAY_MS = 250;

function printReceipt(receiptText: string): void {
  printTextOnThisDevice(receiptText).catch(() => {
    toast.error("No pudimos imprimir el ticket", {
      description: "Lo encuentras en Pedidos, en Cobrados hoy.",
    });
  });
}

/** End of a sale: a notice that leaves by itself, and the ticket if this device prints it. */
export function announceSettledSale(sale: SettledSale): void {
  const { receiptText, receiptRoute, totalCents, changeCents } = sale;
  const offersPrint = receiptText !== null && receiptRoute === "BRANCH_PRINTER";

  toast.success(`Cuenta cobrada, ${formatMxn(totalCents)}`, {
    id: SETTLED_TOAST_ID,
    duration: changeCents > 0 ? CHANGE_NOTICE_MS : NOTICE_MS,
    closeButton: changeCents > 0,
    description:
      changeCents > 0 ? (
        <span className="text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
          Cambio: {formatMxn(changeCents)}
        </span>
      ) : undefined,
    action: offersPrint
      ? { label: "Imprimir", onClick: () => printReceipt(receiptText) }
      : undefined,
  });

  if (receiptText !== null && receiptRoute === "THIS_DEVICE") {
    window.setTimeout(() => printReceipt(receiptText), PRINT_DELAY_MS);
  }
}
