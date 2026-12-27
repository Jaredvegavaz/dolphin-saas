"use client";

import { Send } from "lucide-react";
import { Button } from "@dolphin/ui";
import { formatMxn, type PosOrderDetailDto } from "./types";

/** Total and what comes next: send what the kitchen has not seen, then charge. */
export function PosTicketFooter({
  order,
  billTotalCents,
  unsentDeltaCount,
  canSettlePayments,
  sendingKitchen,
  onSendKitchen,
  onCheckout,
}: {
  order: PosOrderDetailDto;
  billTotalCents: number;
  unsentDeltaCount: number;
  canSettlePayments: boolean;
  sendingKitchen: boolean;
  onSendKitchen: () => void;
  onCheckout: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-col gap-3 border-t border-[var(--border-subtle)] pt-3">
      <dl className="flex flex-col gap-1">
        {order.discountCents > 0 ? (
          <div className="flex justify-between gap-3 text-sm text-[var(--ink-muted)]">
            <dt>Descuento</dt>
            <dd className="tabular-nums">{formatMxn(-order.discountCents)}</dd>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between gap-3 text-[var(--ink-primary)]">
          <dt className="text-base font-semibold">Total</dt>
          <dd className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">
            {formatMxn(billTotalCents)}
          </dd>
        </div>
      </dl>

      {unsentDeltaCount > 0 ? (
        <Button
          type="button"
          variant="brand"
          size="lg"
          className="w-full"
          loading={sendingKitchen}
          onClick={onSendKitchen}
        >
          <Send className="h-5 w-5" aria-hidden="true" />
          Enviar a cocina ({unsentDeltaCount})
        </Button>
      ) : null}
      <Button
        type="button"
        variant="primary"
        size="lg"
        className="min-h-16 w-full text-lg"
        disabled={billTotalCents <= 0 || !canSettlePayments}
        onClick={onCheckout}
      >
        {billTotalCents > 0 ? `Cobrar ${formatMxn(billTotalCents)}` : "Cobrar"}
      </Button>
    </div>
  );
}
