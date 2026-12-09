"use client";

import { CheckCircle2, Trash2 } from "lucide-react";
import { GlassPanel, NumericKeypad, cn } from "@dolphin/ui";
import { formatMxn, type PosPaymentMethodDto } from "./types";

export interface PendingTender {
  key: string;
  paymentMethodId: string;
  methodName: string;
  bucket: PosPaymentMethodDto["bucket"];
  amountCents: number;
  tipCents: number;
  tenderedCents: number | null;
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
    <div className="flex flex-col gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-2.5">
      <span className="text-xs font-semibold text-[var(--ink-secondary)]">
        Pagos en esta operación
      </span>
      {tenders.map((t) => (
        <div key={t.key} className="flex items-center justify-between text-xs">
          <span>
            {t.methodName}
            {t.tipCents > 0 ? ` (+propina ${formatMxn(t.tipCents)})` : ""}
          </span>
          <div className="flex items-center gap-2">
            <span className="tabular-nums font-semibold">
              {formatMxn(t.amountCents + t.tipCents)}
            </span>
            <button
              type="button"
              aria-label="Eliminar abono"
              onClick={() => onRemove(t.key)}
              className="cursor-pointer text-[var(--status-danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CheckoutCashPane({
  isCash,
  currentMethod,
  currentAmountCents,
  currentTipCents,
  tenderedCents,
  changeCents,
  isChangeValid,
  cashTenderRaw,
  onCashTenderChange,
}: {
  isCash: boolean;
  currentMethod: PosPaymentMethodDto | null;
  currentAmountCents: number;
  currentTipCents: number;
  tenderedCents: number;
  changeCents: number;
  isChangeValid: boolean;
  cashTenderRaw: string;
  onCashTenderChange: (val: string) => void;
}) {
  if (!isCash) {
    return (
      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center"
      >
        <CheckCircle2 className="h-8 w-8 text-[var(--accent-secondary)]" aria-hidden="true" />
        <p className="text-sm font-semibold text-[var(--ink-primary)]">
          {currentMethod?.name ?? "Pago electrónico"}
        </p>
        <p className="tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
          {formatMxn(currentAmountCents + currentTipCents)}
        </p>
        {currentTipCents > 0 ? (
          <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
            Incluye {formatMxn(currentTipCents)} de propina
          </p>
        ) : null}
      </GlassPanel>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <GlassPanel plane={1} radius="card" className="flex flex-col gap-1 p-3">
        <div className="flex justify-between text-xs text-[var(--ink-secondary)]">
          <span>Recibido</span>
          <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
            {formatMxn(tenderedCents)}
          </span>
        </div>
        <div className="flex justify-between text-sm font-semibold">
          <span>Cambio a entregar</span>
          <span
            className={cn(
              "tabular-nums",
              isChangeValid ? "text-[var(--status-available)]" : "text-[var(--status-danger)]",
            )}
          >
            {formatMxn(changeCents)}
          </span>
        </div>
      </GlassPanel>
      <NumericKeypad
        value={cashTenderRaw}
        onValueChange={onCashTenderChange}
        quickAmounts={[50, 100, 200, 500]}
        className="max-w-none"
      />
    </div>
  );
}
