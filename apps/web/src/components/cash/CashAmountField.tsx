"use client";

import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { formatCentsToMxn, toCentsFromPesos } from "@dolphin/domain";
import { Button, FormField, Input } from "@dolphin/ui";
import {
  calculateDenominationTotalCents,
  createEmptyDenominationCounts,
  MXN_DENOMINATIONS,
  type DenominationCounts,
} from "@/schemas/cash";

export interface CashAmount {
  /** Null until somebody writes or counts something: an empty box is not zero. */
  totalCents: number | null;
  /** Bills and coins, when they were counted one by one. */
  counts: DenominationCounts | null;
}

function toPesos(cents: number | null): string {
  if (cents === null) return "";
  return Number.isInteger(cents / 100) ? String(cents / 100) : (cents / 100).toFixed(2);
}

function parseAmount(raw: string): number | null {
  const clean = raw.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return toCentsFromPesos(Number.parseFloat(clean));
}

/** How much cash there is: written directly, or added up by counting bills and coins. */
export function CashAmountField({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  value: CashAmount;
  disabled: boolean;
  onChange: (next: CashAmount) => void;
}) {
  const id = useId();
  const [text, setText] = useState(() => toPesos(value.totalCents));
  const isCounting = value.counts !== null;

  function setCount(cents: number, quantity: number) {
    const counts = {
      ...(value.counts ?? createEmptyDenominationCounts()),
      [String(cents)]: Math.max(0, Math.min(100_000, quantity || 0)),
    };
    const totalCents = calculateDenominationTotalCents(counts);
    setText(toPesos(totalCents));
    onChange({ totalCents, counts });
  }

  function toggleCounting() {
    if (isCounting) {
      onChange({ ...value, counts: null });
      return;
    }
    setText("0");
    onChange({ totalCents: 0, counts: createEmptyDenominationCounts() });
  }

  return (
    <div className="flex flex-col gap-3">
      <FormField label={label} htmlFor={id} hint={hint}>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-2xl font-semibold text-[var(--ink-muted)]"
          >
            $
          </span>
          <Input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            value={text}
            readOnly={isCounting}
            disabled={disabled}
            placeholder="0"
            onChange={(event) => {
              setText(event.target.value);
              onChange({ totalCents: parseAmount(event.target.value), counts: null });
            }}
            className="tabular-nums h-16 pl-10 text-3xl font-semibold"
          />
        </div>
      </FormField>

      <Button
        type="button"
        variant="ghost"
        className="-ml-3 self-start"
        aria-expanded={isCounting}
        disabled={disabled}
        onClick={toggleCounting}
      >
        {isCounting ? "Escribir el total" : "Contar billetes y monedas"}
      </Button>

      {value.counts ? (
        <ul className="grid gap-x-8 sm:grid-cols-2">
          {MXN_DENOMINATIONS.map(({ cents, label: name }) => {
            const quantity = value.counts?.[String(cents)] ?? 0;
            return (
              <li key={cents} className="flex min-h-14 items-center gap-1">
                <span className="tabular-nums flex-1 text-base font-medium text-[var(--ink-primary)]">
                  {name}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar uno de ${name}`}
                  disabled={disabled || quantity === 0}
                  onClick={() => setCount(cents, quantity - 1)}
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Input
                  inputMode="numeric"
                  aria-label={`Cuántos de ${name}`}
                  value={quantity === 0 ? "" : String(quantity)}
                  placeholder="0"
                  disabled={disabled}
                  onChange={(event) =>
                    setCount(cents, Number.parseInt(event.target.value.replace(/\D/g, ""), 10))
                  }
                  className="tabular-nums w-16 px-2 text-center"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Agregar uno de ${name}`}
                  disabled={disabled}
                  onClick={() => setCount(cents, quantity + 1)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {value.counts && value.totalCents ? (
        <p aria-live="polite" className="sr-only">
          Total contado: {formatCentsToMxn(value.totalCents)}
        </p>
      ) : null}
    </div>
  );
}
