"use client";

import { CreditCard, Receipt, Scissors, Send } from "lucide-react";
import { Button } from "@dolphin/ui";
import { formatMxn, type PosOrderDetailDto } from "./types";

/** Total and account buttons; stays in view while the dishes above scroll. */
export function PosTicketFooter({
  order,
  billTotalCents,
  unsentDeltaCount,
  canSettlePayments,
  sendingKitchen,
  requestingPreBill,
  onSendKitchen,
  onRequestPreBill,
  onSplit,
  onCheckout,
}: {
  order: PosOrderDetailDto | null;
  billTotalCents: number;
  unsentDeltaCount: number;
  canSettlePayments: boolean;
  sendingKitchen: boolean;
  requestingPreBill: boolean;
  onSendKitchen: () => void;
  onRequestPreBill: () => void;
  onSplit: () => void;
  onCheckout: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-col gap-3 border-t border-[var(--border-subtle)] pt-3">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col text-xs text-[var(--ink-secondary)]">
          <span className="tabular-nums">
            Subtotal {formatMxn(order?.subtotalExclCents ?? 0)}
          </span>
          <span className="tabular-nums">Impuestos {formatMxn(order?.taxCents ?? 0)}</span>
          {order && order.discountCents > 0 ? (
            <span className="tabular-nums text-[var(--status-available)]">
              Descuento -{formatMxn(order.discountCents)}
            </span>
          ) : null}
        </div>
        <p className="tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
          Total {formatMxn(billTotalCents)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="glass"
          disabled={!order || billTotalCents <= 0}
          loading={requestingPreBill}
          onClick={onRequestPreBill}
        >
          <Receipt className="h-4 w-4" aria-hidden="true" />
          Pre-cuenta
        </Button>

        <Button
          type="button"
          variant="glass"
          disabled={!order || billTotalCents <= 0}
          onClick={onSplit}
        >
          <Scissors className="h-4 w-4" aria-hidden="true" />
          Dividir
        </Button>

        <Button
          type="button"
          variant="brand"
          className="px-2"
          disabled={!order || unsentDeltaCount === 0}
          loading={sendingKitchen}
          onClick={onSendKitchen}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Enviar a cocina{unsentDeltaCount > 0 ? ` (${unsentDeltaCount})` : ""}
        </Button>

        <Button
          type="button"
          variant="primary"
          disabled={!order || billTotalCents <= 0 || !canSettlePayments}
          onClick={onCheckout}
        >
          <CreditCard className="h-4 w-4" aria-hidden="true" />
          Cobrar
        </Button>
      </div>
    </div>
  );
}
