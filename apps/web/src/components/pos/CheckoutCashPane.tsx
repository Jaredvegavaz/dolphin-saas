"use client";

import { Trash2 } from "lucide-react";
import { Button, NumericKeypad, cn } from "@dolphin/ui";
import { formatMxn, type PosPaymentMethodDto } from "./types";

export interface PendingTender {
  key: string;
  paymentMethodId: string;
  methodName: string;
  bucket: PosPaymentMethodDto["bucket"];
  amountCents: number;
  tipCents: number;
  tenderedCents: number | null;
  reference: string | null;
}

export function CheckoutTenderList({
  tenders,
  onRemove,
}: {
  tenders: PendingTender[];
  onRemove: (key: string) => void;
}) {
  if (tenders.length === 0) return null;
  return (
    <ul aria-label="Pagos agregados" className="flex flex-col">
      {tenders.map((t) => (
        <li key={t.key} className="flex items-center justify-between gap-2 text-sm">
          <span>
            {t.methodName}
            {t.tipCents > 0 ? ` (propina ${formatMxn(t.tipCents)})` : ""}
            {t.reference ? `, ${t.reference}` : ""}
          </span>
          <span className="flex items-center gap-1">
            <span className="font-semibold tabular-nums">
              {formatMxn(t.amountCents + t.tipCents)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Quitar el pago con ${t.methodName}`}
              onClick={() => onRemove(t.key)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** What the customer hands over in cash and what goes back. */
export function CheckoutCashPane({
  tenderedCents,
  changeCents,
  isChangeValid,
  cashTenderRaw,
  onCashTenderChange,
}: {
  tenderedCents: number;
  changeCents: number;
  isChangeValid: boolean;
  cashTenderRaw: string;
  onCashTenderChange: (val: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <dl className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between text-sm text-[var(--ink-secondary)]">
          <dt>Recibes</dt>
          <dd className="text-lg font-semibold tabular-nums text-[var(--ink-primary)]">
            {formatMxn(tenderedCents)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between text-sm text-[var(--ink-secondary)]">
          <dt>Cambio</dt>
          <dd
            className={cn(
              "text-lg font-semibold tabular-nums",
              isChangeValid ? "text-[var(--ink-primary)]" : "text-[var(--status-danger)]",
            )}
          >
            {isChangeValid ? formatMxn(changeCents) : "Falta dinero"}
          </dd>
        </div>
      </dl>
      <NumericKeypad
        value={cashTenderRaw}
        onValueChange={onCashTenderChange}
        quickAmounts={[50, 100, 200, 500]}
        className="max-w-none"
      />
    </div>
  );
}
