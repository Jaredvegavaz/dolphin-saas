"use client";

import { useState } from "react";
import { Calculator, Coins, Minus, Plus, RotateCcw } from "lucide-react";
import { formatCentsToMxn, toCentsFromPesos } from "@dolphin/domain";
import { Button, GlassPanel, NumericKeypad } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import {
  calculateDenominationTotalCents,
  createEmptyDenominationCounts,
  MXN_DENOMINATIONS,
  type DenominationCounts,
} from "@/schemas/cash";

export interface DenominationCounterProps {
  valueCents: number;
  counts: DenominationCounts;
  onChange: (next: { totalCents: number; counts: DenominationCounts }) => void;
  disabled?: boolean;
  label?: string;
}

function centsToKeypadInput(cents: number): string {
  if (cents <= 0) return "";
  const pesos = cents / 100;
  return Number.isInteger(pesos) ? String(pesos) : pesos.toFixed(2);
}

export function DenominationCounter({
  valueCents,
  counts,
  onChange,
  disabled = false,
  label = esMxMessages.cash.denominations.title,
}: DenominationCounterProps) {
  const [mode, setMode] = useState<"denominations" | "keypad">("denominations");
  const [keypadText, setKeypadText] = useState(() =>
    centsToKeypadInput(valueCents),
  );

  const bills = MXN_DENOMINATIONS.filter((d) => d.kind === "bill");
  const coins = MXN_DENOMINATIONS.filter((d) => d.kind === "coin");

  function updateDenomCount(cents: number, nextCount: number) {
    const safeCount = Math.max(0, Math.min(100_000, Math.floor(nextCount)));
    const nextCounts: DenominationCounts = {
      ...counts,
      [String(cents)]: safeCount,
    };
    const nextTotal = calculateDenominationTotalCents(nextCounts);
    setKeypadText(centsToKeypadInput(nextTotal));
    onChange({ totalCents: nextTotal, counts: nextCounts });
  }

  function handleKeypadChange(raw: string) {
    setKeypadText(raw);
    const parsedNum = Number.parseFloat(raw || "0");
    const nextCents = Number.isFinite(parsedNum) && parsedNum >= 0
      ? toCentsFromPesos(parsedNum)
      : 0;
    onChange({
      totalCents: nextCents,
      counts: createEmptyDenominationCounts(),
    });
  }

  function handleReset() {
    setKeypadText("");
    onChange({
      totalCents: 0,
      counts: createEmptyDenominationCounts(),
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink-secondary)]">
          {label}
        </span>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={mode === "denominations" ? "brand" : "glass"}
            size="sm"
            disabled={disabled}
            onClick={() => setMode("denominations")}
          >
            <Coins className="h-4 w-4" aria-hidden="true" />
            <span>Denominaciones</span>
          </Button>
          <Button
            type="button"
            variant={mode === "keypad" ? "brand" : "glass"}
            size="sm"
            disabled={disabled}
            onClick={() => {
              setKeypadText(centsToKeypadInput(valueCents));
              setMode("keypad");
            }}
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>Teclado</span>
          </Button>
        </div>
      </div>

      <GlassPanel
        plane={1}
        radius="card"
        className="flex items-center justify-between gap-3 px-4 py-3"
      >
        <span className="text-xs font-medium text-[var(--ink-secondary)]">
          {esMxMessages.cash.denominations.totalCounted}
        </span>
        <div className="flex items-center gap-2">
          <span className="tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(valueCents)}
          </span>
          {valueCents > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              onClick={handleReset}
              aria-label={esMxMessages.cash.denominations.clearCounts}
              title={esMxMessages.cash.denominations.clearCounts}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </GlassPanel>

      {mode === "keypad" ? (
        <div className="flex justify-center">
          <NumericKeypad
            value={keypadText}
            onValueChange={handleKeypadChange}
            quickAmounts={[100, 200, 500, 1000]}
            quickAmountMode="add"
            disabled={disabled}
            ariaLabel="Teclado para monto en efectivo"
            clearLabel={esMxMessages.common.clear}
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { title: esMxMessages.cash.denominations.bills, items: bills },
            { title: esMxMessages.cash.denominations.coins, items: coins },
          ].map((group) => (
            <GlassPanel
              key={group.title}
              plane={1}
              radius="card"
              className="flex flex-col gap-2 p-3"
            >
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                {group.title}
              </span>
              <div className="flex flex-col gap-1.5">
                {group.items.map((denom) => {
                  const qty = counts[String(denom.cents)] ?? 0;
                  return (
                    <div
                      key={denom.cents}
                      className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-2.5 py-1.5"
                    >
                      <div className="min-w-16">
                        <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                          {denom.label}
                        </span>
                        <p className="tabular-nums text-[11px] text-[var(--ink-muted)]">
                          {formatCentsToMxn(qty * denom.cents)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={disabled || qty <= 0}
                          onClick={() => updateDenomCount(denom.cents, qty - 1)}
                          aria-label={`Restar ${denom.label}`}
                          className="spatial-focus-ring inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>

                        <input
                          type="number"
                          min={0}
                          max={100000}
                          step={1}
                          disabled={disabled}
                          value={qty}
                          onChange={(e) => {
                            const val = Number.parseInt(e.target.value || "0", 10);
                            updateDenomCount(
                              denom.cents,
                              Number.isNaN(val) ? 0 : val,
                            );
                          }}
                          aria-label={`Cantidad de ${denom.label}`}
                          className="spatial-focus-ring tabular-nums h-11 w-14 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] text-center text-sm font-semibold text-[var(--ink-primary)]"
                        />

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => updateDenomCount(denom.cents, qty + 1)}
                          aria-label={`Sumar ${denom.label}`}
                          className="spatial-focus-ring inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
    </div>
  );
}
