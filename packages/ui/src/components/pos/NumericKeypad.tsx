"use client";

import { useCallback, useId, useState, type KeyboardEvent } from "react";
import { Delete, RotateCcw } from "lucide-react";
import { cn } from "../../lib/cn";
import { useSpatialReducedMotion } from "../../lib/motion";
import { GlassPanel } from "../spatial/GlassPanel";

export interface NumericKeypadProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onQuickAmount?: (amount: number) => void;
  quickAmounts?: readonly number[];
  showQuickAmounts?: boolean;
  quickAmountMode?: "set" | "add";
  currencyPrefix?: string;
  allowDecimal?: boolean;
  maxDecimals?: number;
  maxLength?: number;
  disabled?: boolean;
  ariaLabel?: string;
  clearLabel?: string;
  backspaceLabel?: string;
  className?: string;
}

const DIGIT_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const DEFAULT_QUICK_AMOUNTS = [50, 100, 200, 500] as const;

function sanitizeNumericInput(
  raw: string,
  allowDecimal: boolean,
  maxDecimals: number,
  maxLength: number,
): string {
  const safeMaxDecimals = Math.max(0, maxDecimals);
  const safeMaxLength = Math.max(1, maxLength);
  let normalized = "";
  let hasDot = false;
  let decimalCount = 0;

  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      if (hasDot && decimalCount >= safeMaxDecimals) {
        continue;
      }
      normalized += ch;
      if (hasDot) {
        decimalCount += 1;
      }
    } else if (ch === "." && allowDecimal && !hasDot) {
      if (normalized.length === 0) {
        normalized = "0.";
      } else {
        normalized += ".";
      }
      hasDot = true;
    }
  }

  if (normalized.length > 1 && normalized.startsWith("0") && !normalized.startsWith("0.")) {
    normalized = normalized.replace(/^0+/, "") || "0";
  }

  return normalized.slice(0, safeMaxLength);
}

/** Tactile >=52px Spatial Glass numeric keypad with quick MXN bill pills. */
export function NumericKeypad({
  value,
  defaultValue = "",
  onValueChange,
  onQuickAmount,
  quickAmounts = DEFAULT_QUICK_AMOUNTS,
  showQuickAmounts = true,
  quickAmountMode = "set",
  currencyPrefix = "$",
  allowDecimal = true,
  maxDecimals = 2,
  maxLength = 12,
  disabled = false,
  ariaLabel = "Teclado numérico",
  clearLabel = "Limpiar",
  backspaceLabel = "Borrar",
  className,
}: NumericKeypadProps) {
  const [internalValue, setInternalValue] = useState(() =>
    sanitizeNumericInput(defaultValue, allowDecimal, maxDecimals, maxLength),
  );
  const reducedMotion = useSpatialReducedMotion();
  const groupId = useId();

  const isControlled = value !== undefined;
  const currentValue = sanitizeNumericInput(
    isControlled ? value : internalValue,
    allowDecimal,
    maxDecimals,
    maxLength,
  );

  const commitValue = useCallback(
    (nextRaw: string) => {
      const sanitized = sanitizeNumericInput(
        nextRaw,
        allowDecimal,
        maxDecimals,
        maxLength,
      );
      if (!isControlled) {
        setInternalValue(sanitized);
      }
      onValueChange?.(sanitized);
    },
    [allowDecimal, isControlled, maxDecimals, maxLength, onValueChange],
  );

  const handleAppend = useCallback(
    (token: string) => {
      if (disabled) {
        return;
      }
      if (token === "." && (!allowDecimal || currentValue.includes("."))) {
        return;
      }
      if (token === "00" && currentValue.length === 0) {
        commitValue("0");
        return;
      }
      commitValue(`${currentValue}${token}`);
    },
    [allowDecimal, commitValue, currentValue, disabled],
  );

  const handleBackspace = useCallback(() => {
    if (disabled || currentValue.length === 0) {
      return;
    }
    commitValue(currentValue.slice(0, -1));
  }, [commitValue, currentValue, disabled]);

  const handleClear = useCallback(() => {
    if (disabled || currentValue.length === 0) {
      return;
    }
    commitValue("");
  }, [commitValue, currentValue.length, disabled]);

  const handleQuickPill = useCallback(
    (amount: number) => {
      if (disabled) {
        return;
      }
      if (quickAmountMode === "add") {
        const base = Number.parseFloat(currentValue || "0");
        const nextTotal = (Number.isFinite(base) ? base : 0) + amount;
        commitValue(String(nextTotal));
      } else {
        commitValue(String(amount));
      }
      onQuickAmount?.(amount);
    },
    [commitValue, currentValue, disabled, onQuickAmount, quickAmountMode],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      handleAppend(event.key);
      return;
    }
    if (event.key === "." && allowDecimal) {
      event.preventDefault();
      handleAppend(".");
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      handleBackspace();
      return;
    }
    if (event.key === "Escape" || event.key === "Delete") {
      event.preventDefault();
      handleClear();
    }
  };

  const keyButtonClass = cn(
    "spatial-focus-ring inline-flex min-h-[52px] min-w-[52px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-xl font-medium text-[var(--ink-primary)] shadow-[var(--elevation-1)] select-none tabular-nums",
    "transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
    !disabled && "spatial-hover-glass cursor-pointer",
    !disabled && !reducedMotion && "active:scale-[0.96]",
    disabled && "cursor-not-allowed opacity-50",
  );

  const utilityButtonClass = cn(
    "spatial-focus-ring inline-flex min-h-[52px] min-w-[52px] items-center justify-center gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-sm font-medium text-[var(--ink-secondary)] select-none",
    "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
    !disabled && "spatial-hover-surface cursor-pointer",
    !disabled && !reducedMotion && "active:scale-[0.96]",
    disabled && "cursor-not-allowed opacity-50",
  );

  return (
    <GlassPanel
      plane={2}
      radius="sheet"
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={groupId}
      onKeyDown={handleKeyDown}
      className={cn("flex w-full max-w-sm flex-col gap-3 p-4", className)}
    >
      <span id={groupId} className="sr-only">
        {ariaLabel}
      </span>

      {showQuickAmounts && quickAmounts.length > 0 ? (
        <div
          role="group"
          aria-label="Denominaciones rápidas"
          className="grid grid-cols-4 gap-2"
        >
          {quickAmounts.map((amount) => (
            <button
              key={amount}
              type="button"
              disabled={disabled}
              onClick={() => handleQuickPill(amount)}
              className={cn(
                "spatial-focus-ring inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--accent-secondary-soft)] px-2.5 text-sm font-semibold text-[var(--accent-secondary)] tabular-nums select-none",
                "transition-[transform,background-color,opacity] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                !disabled && "cursor-pointer hover:opacity-90",
                !disabled && !reducedMotion && "active:scale-[0.96]",
                disabled && "cursor-not-allowed opacity-50",
              )}
            >
              {currencyPrefix}
              {amount}
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2.5">
        {DIGIT_KEYS.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => handleAppend(digit)}
            className={keyButtonClass}
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleAppend("00")}
          className={keyButtonClass}
        >
          00
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleAppend("0")}
          className={cn(keyButtonClass, !allowDecimal && "col-span-2")}
        >
          0
        </button>

        {allowDecimal ? (
          <button
            type="button"
            disabled={disabled || currentValue.includes(".")}
            aria-label="Punto decimal"
            onClick={() => handleAppend(".")}
            className={cn(
              keyButtonClass,
              currentValue.includes(".") && "cursor-not-allowed opacity-50",
            )}
          >
            .
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={disabled || currentValue.length === 0}
          onClick={handleClear}
          aria-label={clearLabel}
          className={utilityButtonClass}
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{clearLabel}</span>
        </button>

        <button
          type="button"
          disabled={disabled || currentValue.length === 0}
          onClick={handleBackspace}
          aria-label={backspaceLabel}
          className={utilityButtonClass}
        >
          <Delete aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{backspaceLabel}</span>
        </button>
      </div>
    </GlassPanel>
  );
}
