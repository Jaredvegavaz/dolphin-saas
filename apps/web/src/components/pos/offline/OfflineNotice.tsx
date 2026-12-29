"use client";

import { useState } from "react";
import { WifiOff } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";
import { removeOfflineSale, type SavedOfflineSale } from "@/lib/offline/register-sales";
import { formatMxn } from "../types";

function sumPaid(sale: SavedOfflineSale): number {
  return sale.payments.reduce((sum, p) => sum + p.amountCents + p.tipCents, 0);
}

/** Says the register lost its connection and what can still be done. Gone when all is well. */
export function OfflineNotice({
  isOnline,
  sales,
  onRetry,
}: {
  isOnline: boolean;
  sales: readonly SavedOfflineSale[];
  onRetry: (id: string) => void;
}) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const toReview = sales.filter((sale) => sale.error);
  if (isOnline && toReview.length === 0) return null;
  const savedCount = sales.length - toReview.length;

  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-[var(--status-warning-soft)] px-4 py-2 text-[var(--ink-primary)] lg:px-5"
    >
      {isOnline ? null : (
        <p className="flex min-h-11 items-center gap-3 text-sm">
          <WifiOff className="h-5 w-5 shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
          <span>
            <span className="font-semibold">Sin internet.</span> Sí puedes cobrar: se guarda en
            este equipo y se registra solo al volver. No cierres esta pantalla.
            {savedCount > 0
              ? ` ${savedCount === 1 ? "1 cobro guardado" : `${savedCount} cobros guardados`}.`
              : ""}
          </span>
        </p>
      )}
      {toReview.length > 0 ? (
        <Button type="button" variant="glass" onClick={() => setReviewOpen(true)}>
          {toReview.length === 1
            ? "1 cobro necesita revisión"
            : `${toReview.length} cobros necesitan revisión`}
        </Button>
      ) : null}

      <Dialog open={reviewOpen && toReview.length > 0} onOpenChange={setReviewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Cobros por revisar</DialogTitle>
            <DialogDescription>
              Se cobraron sin internet y Dolphin no pudo registrarlos solo.
            </DialogDescription>
          </DialogHeader>
          <ul className="mt-4 flex max-h-[60dvh] flex-col divide-y divide-[var(--border-subtle)] overflow-y-auto">
            {toReview.map((sale) => (
              <li key={sale.id} className="flex flex-col gap-2 py-3">
                <p className="flex justify-between gap-3 text-base font-semibold text-[var(--ink-primary)]">
                  <span>
                    {sale.title},{" "}
                    {new Date(sale.takenAtIso).toLocaleTimeString("es-MX", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="tabular-nums">{formatMxn(sumPaid(sale))}</span>
                </p>
                <p className="text-sm text-[var(--ink-secondary)]">{sale.error}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!isOnline}
                    onClick={() => onRetry(sale.id)}
                  >
                    Intentar otra vez
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => removeOfflineSale(sale.id)}
                  >
                    Ya lo registré a mano
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
