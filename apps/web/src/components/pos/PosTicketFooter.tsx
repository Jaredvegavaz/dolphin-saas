"use client";

import { Send, Split } from "lucide-react";
import { Button } from "@dolphin/ui";
import { formatMxn, type PosOrderDetailDto } from "./types";

/** Total and account buttons; stays in view while the dishes above scroll. */
export function PosTicketFooter({
  order,
  billTotalCents,
  unsentDeltaCount,
  canSettlePayments,
  sendingKitchen,
  onSendKitchen,
  onSplit,
  onCheckout,
}: {
  order: PosOrderDetailDto | null;
  billTotalCents: number;
  unsentDeltaCount: number;
  canSettlePayments: boolean;
  sendingKitchen: boolean;
  onSendKitchen: () => void;
  onSplit: () => void;
  onCheckout: () => void;
}) {
  const hasBill = order !== null && billTotalCents > 0;
  return (
    <div className="flex shrink-0 flex-col gap-3 border-t border-[var(--border-subtle)] pt-3">
      <dl className="flex flex-col gap-1 text-sm text-[var(--ink-muted)]">
        <AmountRow label="Subtotal" cents={order?.subtotalExclCents ?? 0} />
        <AmountRow label="Impuestos" cents={order?.taxCents ?? 0} />
        {order && order.discountCents > 0 ? (
          <AmountRow label="Descuento" cents={-order.discountCents} />
        ) : null}
        <div className="flex items-baseline justify-between gap-3 text-[var(--ink-primary)]">
          <dt className="text-base font-semibold">Total</dt>
          <dd className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">
            {formatMxn(billTotalCents)}
          </dd>
        </div>
      </dl>

      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-2">
        <Button
          type="button"
          variant="glass"
          size="lg"
          className="px-3 text-sm"
          disabled={!order || unsentDeltaCount === 0}
          loading={sendingKitchen}
          onClick={onSendKitchen}
        >
          <Send className="h-5 w-5" aria-hidden="true" />
          Enviar a cocina{unsentDeltaCount > 0 ? ` (${unsentDeltaCount})` : ""}
        </Button>
        <Button
          type="button"
          variant="glass"
          size="lg"
          className="px-3 text-sm"
          disabled={!hasBill}
          onClick={onSplit}
        >
          <Split className="h-5 w-5" aria-hidden="true" />
          Dividir
        </Button>
      </div>
      <Button
        type="button"
        variant="primary"
        size="lg"
        className="min-h-16 w-full text-lg"
        disabled={!hasBill || !canSettlePayments}
        onClick={onCheckout}
      >
        {hasBill ? `Cobrar ${formatMxn(billTotalCents)}` : "Cobrar"}
      </Button>
    </div>
  );
}

function AmountRow({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="tabular-nums text-[var(--ink-primary)]">{formatMxn(cents)}</dd>
    </div>
  );
}
