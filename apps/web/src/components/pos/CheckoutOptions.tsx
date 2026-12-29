"use client";

import { Banknote, CreditCard, TriangleAlert } from "lucide-react";
import { Button, Input, cn } from "@dolphin/ui";
import type { PosPaymentMethodDto } from "./types";

const HEADING = "text-sm font-semibold text-[var(--ink-primary)]";
const SELECTED =
  "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]";
const UNSELECTED =
  "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]";

/** Large payment choices: picking the wrong one costs money, so names are never cut. */
export function CheckoutMethodPicker({
  methods,
  selectedId,
  onSelect,
}: {
  methods: PosPaymentMethodDto[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div role="group" aria-labelledby="checkout-method" className="flex flex-col gap-2">
      <span id="checkout-method" className={HEADING}>
        Forma de pago
      </span>
      <div className="grid grid-cols-2 gap-2">
        {methods.map((method) => {
          const Icon = method.bucket === "CASH" ? Banknote : CreditCard;
          const selected = method.id === selectedId;
          return (
            <button
              key={method.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(method.id)}
              className={cn(
                "spatial-focus-ring flex min-h-16 cursor-pointer flex-col items-start justify-center gap-1 sm:flex-row sm:items-center sm:justify-start sm:gap-2.5 rounded-[var(--radius-control)] border px-3 py-2 text-left text-sm font-semibold",
                selected ? SELECTED : UNSELECTED,
              )}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{method.name.replace("/", " / ")}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CheckoutTipPicker({
  presets,
  value,
  customRaw,
  onChange,
  onCustomChange,
}: {
  presets: number[];
  value: number | "custom";
  customRaw: string;
  onChange: (value: number | "custom") => void;
  onCustomChange: (raw: string) => void;
}) {
  const options: Array<{ value: number | "custom"; label: string }> = [
    ...presets.map((bps) => ({
      value: bps,
      label: bps === 0 ? "Sin" : `${Math.round(bps / 100)}%`,
    })),
    { value: "custom", label: "Otra" },
  ];
  return (
    <div role="group" aria-labelledby="checkout-tip" className="flex flex-col gap-2">
      <span id="checkout-tip" className={HEADING}>
        Propina
      </span>
      <div className="flex gap-1.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            aria-label={option.value === 0 ? "Sin propina" : undefined}
            onClick={() => onChange(option.value)}
            className={cn(
              "spatial-focus-ring tabular-nums inline-flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border px-1 text-sm font-medium",
              option.value === value ? SELECTED : UNSELECTED,
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      {value === "custom" ? (
        <Input
          value={customRaw}
          onChange={(event) => onCustomChange(event.target.value)}
          inputMode="decimal"
          aria-label="Propina en pesos"
          placeholder="Propina en pesos, ej. 50"
          className="tabular-nums"
        />
      ) : null}
    </div>
  );
}

/** Every charge belongs to a shift, so without one the only thing to do is open it. */
export function MissingShiftNotice({ onOpenShift }: { onOpenShift: () => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-[var(--radius-control)] bg-[var(--status-danger-soft)] p-3 text-sm text-[var(--ink-primary)]">
      <div className="flex items-center gap-2">
        <TriangleAlert
          className="h-4 w-4 shrink-0 text-[var(--status-danger)]"
          aria-hidden="true"
        />
        <span>
          No hay caja abierta. Ábrela para empezar a cobrar; así el cobro entra en el corte.
        </span>
      </div>
      <Button type="button" variant="glass" className="self-start" onClick={onOpenShift}>
        Abrir caja
      </Button>
    </div>
  );
}

/** Lets the shift be compared with the card terminal, charge by charge. */
export function PaymentReferenceField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-[var(--ink-secondary)]">
      Últimos 4 de la tarjeta o autorización (opcional)
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={40}
        autoComplete="off"
      />
    </label>
  );
}
