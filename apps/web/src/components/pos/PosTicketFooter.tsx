"use client";

import { Send } from "lucide-react";
import { Button } from "@dolphin/ui";
import { readOrderBalance } from "./order-balance";
import { formatMxn, type PosOrderDetailDto } from "./types";

/** Total and what comes next: send what the kitchen has not seen, then charge. */
export function PosTicketFooter({
  order,
  unsentDeltaCount,
  canSettlePayments,
  sendingKitchen,
  onSendKitchen,
  onCheckout,
}: {
  order: PosOrderDetailDto;
  unsentDeltaCount: number;
  canSettlePayments: boolean;
  sendingKitchen: boolean;
  onSendKitchen: () => void;
  onCheckout: () => void;
}) {
  const { billCents, paidCents, pendingCents } = readOrderBalance(order);
  const isFree = billCents === 0 && order.lines.some((line) => line.qty > 0);
  return (
    <div className="flex shrink-0 flex-col gap-3 border-t border-[var(--border-subtle)] pt-3">
      <dl className="flex flex-col gap-1">
        {order.discountCents > 0 ? (
          <div className="flex justify-between gap-3 text-sm text-[var(--ink-muted)]">
            <dt>Descuento</dt>
            <dd className="tabular-nums">{formatMxn(-order.discountCents)}</dd>
          </div>
        ) : null}
        {paidCents > 0 ? (
          <>
            <div className="flex justify-between gap-3 text-sm text-[var(--ink-muted)]">
              <dt>Total de la cuenta</dt>
              <dd className="tabular-nums">{formatMxn(billCents)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-sm text-[var(--ink-muted)]">
              <dt>Ya pagaron</dt>
              <dd className="tabular-nums">{formatMxn(-paidCents)}</dd>
            </div>
          </>
        ) : null}
        <div className="flex items-baseline justify-between gap-3 text-[var(--ink-primary)]">
          <dt className="text-base font-semibold">{paidCents > 0 ? "Falta" : "Total"}</dt>
          <dd className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">
            {formatMxn(pendingCents)}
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
        disabled={(pendingCents <= 0 && !isFree) || !canSettlePayments}
        onClick={onCheckout}
      >
        {isFree
          ? "Cerrar sin cobro"
          : pendingCents > 0
            ? `Cobrar ${formatMxn(pendingCents)}`
            : "Cobrar"}
      </Button>
    </div>
  );
}
