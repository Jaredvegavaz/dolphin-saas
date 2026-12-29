"use client";

import { useCallback, useId, useState, type KeyboardEvent } from "react";
import { Check, Delete, Loader2, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";
import { GlassPanel } from "./spatial/GlassPanel";

export interface PinPadProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (pin: string) => void;
  onComplete?: (pin: string) => void;
  minLength?: number;
  maxLength?: number;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  clearLabel?: string;
  backspaceLabel?: string;
  /** Without the surrounding card, for screens that only ask for the PIN. */
  plain?: boolean;
  className?: string;
}

const DIGIT_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

function sanitizePin(raw: string, maxLength: number): string {
  return raw.replace(/\D/g, "").slice(0, maxLength);
}

/** Numeric keypad with >=64px keys for employee PIN login and terminal unlock. */
export function PinPad({
  value,
  defaultValue = "",
  onValueChange,
  onComplete,
  minLength = 4,
  maxLength = 6,
  disabled = false,
  loading = false,
  error,
  title,
  subtitle,
  submitLabel = "Confirmar",
  clearLabel = "Limpiar",
  backspaceLabel = "Borrar",
  plain = false,
  className,
}: PinPadProps) {
  const safeMaxLength = Math.max(1, maxLength);
  const safeMinLength = Math.min(Math.max(1, minLength), safeMaxLength);
  const [internalPin, setInternalPin] = useState(() =>
    sanitizePin(defaultValue, safeMaxLength),
  );
  const reducedMotion = useSpatialReducedMotion();
  const titleId = useId();
  const errorId = useId();

  const isControlled = value !== undefined;
  const currentPin = sanitizePin(isControlled ? value : internalPin, safeMaxLength);
  const isBlocked = disabled || loading;
  const canSubmit = currentPin.length >= safeMinLength && !isBlocked;

  const updatePin = useCallback(
    (nextRaw: string) => {
      const next = sanitizePin(nextRaw, safeMaxLength);
      if (!isControlled) {
        setInternalPin(next);
      }
      onValueChange?.(next);
    },
    [isControlled, onValueChange, safeMaxLength],
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (isBlocked || currentPin.length >= safeMaxLength) {
        return;
      }
      updatePin(`${currentPin}${digit}`);
    },
    [currentPin, isBlocked, safeMaxLength, updatePin],
  );

  const handleBackspace = useCallback(() => {
    if (isBlocked || currentPin.length === 0) {
      return;
    }
    updatePin(currentPin.slice(0, -1));
  }, [currentPin, isBlocked, updatePin]);

  const handleClear = useCallback(() => {
    if (isBlocked || currentPin.length === 0) {
      return;
    }
    updatePin("");
  }, [currentPin.length, isBlocked, updatePin]);

  const handleSubmit = useCallback(() => {
    if (!canSubmit) {
      return;
    }
    onComplete?.(currentPin);
  }, [canSubmit, currentPin, onComplete]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isBlocked || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      handleDigit(event.key);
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
      return;
    }

    if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const keyButtonClass = cn(
    "spatial-focus-ring inline-flex min-h-16 min-w-14 items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-2xl font-medium text-[var(--ink-primary)] select-none tabular-nums",
    "transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)]",
    !isBlocked && "spatial-hover-glass cursor-pointer",
    !isBlocked && !reducedMotion && "active:scale-[0.97]",
    isBlocked && "cursor-not-allowed border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--ink-secondary)] shadow-none",
  );

  const utilityButtonClass = cn(
    "spatial-focus-ring inline-flex min-h-16 min-w-14 items-center justify-center rounded-[var(--radius-card)] text-sm font-medium text-[var(--ink-secondary)] select-none",
    "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]",
    !isBlocked && "spatial-hover-surface cursor-pointer",
    !isBlocked && !reducedMotion && "active:scale-[0.97]",
    isBlocked && "cursor-not-allowed opacity-55",
  );

  return (
    <GlassPanel
      plane={2}
      radius="sheet"
      tabIndex={0}
      role="region"
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={error ? errorId : undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        "spatial-focus-ring flex w-full flex-col items-stretch gap-5",
        plain ? "bg-transparent! shadow-none!" : "p-6",
        className,
      )}
    >
      {title || subtitle ? (
        <div className="flex w-full flex-col items-center gap-1 text-center">
          {title ? (
            <h2
              id={titleId}
              className="font-sans text-lg font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
            >
              {title}
            </h2>
          ) : null}
          {subtitle ? (
            <p className="text-sm text-[var(--ink-secondary)]">{subtitle}</p>
          ) : null}
        </div>
      ) : null}

      <motion.div
        role="group"
        aria-label={`PIN ingresado: ${currentPin.length} de ${safeMaxLength} dígitos`}
        initial={false}
        animate={
          error && !reducedMotion
            ? { x: [0, -6, 6, -4, 4, 0] }
            : { x: 0 }
        }
        transition={
          reducedMotion
            ? { duration: 0 }
            : { duration: 0.28, ease: [0.23, 1, 0.32, 1] }
        }
        className={cn(
          "flex w-full items-center justify-center gap-4.5 rounded-[var(--radius-control)] py-2",
          error && "bg-[var(--status-danger-soft)]",
        )}
      >
        {Array.from({ length: safeMaxLength }, (_, index) => {
          const isFilled = index < currentPin.length;
          return (
            <span
              key={index}
              aria-hidden="true"
              className={cn(
                "h-4 w-4 rounded-[var(--radius-pill)] border-[1.5px] transition-[background-color] duration-150 ease-[var(--ease-out)]",
                isFilled
                  ? error
                    ? "border-[var(--status-danger)] bg-[var(--status-danger)]"
                    : "border-[var(--accent-primary)] bg-[var(--accent-primary)]"
                  : "border-[var(--border-control)]",
              )}
            />
          );
        })}
      </motion.div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-center text-sm font-medium text-[var(--status-danger)]"
        >
          {error}
        </p>
      ) : null}

      <div className="grid w-full grid-cols-3 gap-3">
        {DIGIT_KEYS.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={isBlocked || currentPin.length >= safeMaxLength}
            onClick={() => handleDigit(digit)}
            className={keyButtonClass}
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          disabled={isBlocked || currentPin.length === 0}
          onClick={handleClear}
          aria-label={clearLabel}
          title={clearLabel}
          className={utilityButtonClass}
        >
          <RotateCcw
            aria-hidden="true"
            className="h-6 w-6 text-[var(--ink-secondary)]"
            strokeWidth={1.5}
          />
        </button>

        <button
          type="button"
          disabled={isBlocked || currentPin.length >= safeMaxLength}
          onClick={() => handleDigit("0")}
          className={keyButtonClass}
        >
          0
        </button>

        <button
          type="button"
          disabled={isBlocked || currentPin.length === 0}
          onClick={handleBackspace}
          aria-label={backspaceLabel}
          title={backspaceLabel}
          className={utilityButtonClass}
        >
          <Delete
            aria-hidden="true"
            className="h-6 w-6 text-[var(--ink-secondary)]"
            strokeWidth={1.5}
          />
        </button>
      </div>

      <button
        type="button"
        disabled={!canSubmit}
        onClick={handleSubmit}
        className={cn(
          "spatial-focus-ring inline-flex min-h-14 min-w-14 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] px-6 text-base font-semibold select-none",
          "transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)]",
          canSubmit
            ? "cursor-pointer bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)] shadow-[var(--elevation-1)] hover:bg-[var(--accent-primary-hover)] active:bg-[var(--accent-primary-active)]"
            : "cursor-not-allowed border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--ink-secondary)] shadow-none",
          canSubmit && !reducedMotion && "active:scale-[0.98]",
        )}
      >
        {loading ? (
          <Loader2
            aria-hidden="true"
            className={cn(
              "h-4 w-4",
              !canSubmit && "text-[var(--ink-muted)]",
              !reducedMotion && "animate-spin",
            )}
            strokeWidth={1.5}
          />
        ) : (
          <Check
            aria-hidden="true"
            className={cn("h-4 w-4", !canSubmit && "text-[var(--ink-muted)]")}
            strokeWidth={1.5}
          />
        )}
        <span>{submitLabel}</span>
      </button>
    </GlassPanel>
  );
}
