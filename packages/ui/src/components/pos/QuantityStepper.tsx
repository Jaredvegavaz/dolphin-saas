"use client";

import { useCallback, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "../../lib/cn";
import { useSpatialReducedMotion } from "../../lib/motion";

export interface QuantityStepperProps {
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  size?: "sm" | "md";
  formatValue?: (value: number) => string;
  ariaLabel?: string;
  decrementLabel?: string;
  incrementLabel?: string;
  className?: string;
}

function clampQuantity(next: number, min: number, max?: number): number {
  const lowerBounded = Math.max(min, next);
  return max !== undefined ? Math.min(max, lowerBounded) : lowerBounded;
}

/** Tactile pill quantity stepper with >=44px hit targets and tabular-nums readout. */
export function QuantityStepper({
  value,
  defaultValue = 1,
  onValueChange,
  min = 0,
  max,
  step = 1,
  disabled = false,
  size = "md",
  formatValue,
  ariaLabel = "Cantidad",
  decrementLabel = "Disminuir cantidad",
  incrementLabel = "Aumentar cantidad",
  className,
}: QuantityStepperProps) {
  const safeStep = step > 0 ? step : 1;
  const [internalValue, setInternalValue] = useState(() =>
    clampQuantity(defaultValue, min, max),
  );
  const reducedMotion = useSpatialReducedMotion();

  const isControlled = value !== undefined;
  const currentValue = clampQuantity(
    isControlled ? value : internalValue,
    min,
    max,
  );

  const canDecrement = !disabled && currentValue > min;
  const canIncrement = !disabled && (max === undefined || currentValue < max);

  const commit = useCallback(
    (nextRaw: number) => {
      const next = clampQuantity(nextRaw, min, max);
      if (!isControlled) {
        setInternalValue(next);
      }
      onValueChange?.(next);
    },
    [isControlled, max, min, onValueChange],
  );

  const buttonClass = (enabled: boolean) =>
    cn(
      "spatial-focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-primary)] select-none",
      "transition-[transform,background-color,opacity] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
      enabled
        ? "spatial-hover-surface cursor-pointer"
        : "cursor-not-allowed opacity-40",
      enabled && !reducedMotion && "active:scale-[0.94]",
    );

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] p-1 shadow-[var(--glass-rim-specular),var(--elevation-1)]",
        disabled && "opacity-60",
        className,
      )}
    >
      <button
        type="button"
        disabled={!canDecrement}
        onClick={() => commit(currentValue - safeStep)}
        aria-label={decrementLabel}
        className={buttonClass(canDecrement)}
      >
        <Minus aria-hidden="true" className="h-4 w-4" />
      </button>

      <span
        aria-live="polite"
        className={cn(
          "tabular-nums text-center font-semibold text-[var(--ink-primary)] select-none",
          size === "sm" ? "min-w-8 px-1.5 text-sm" : "min-w-10 px-2 text-base",
        )}
      >
        {formatValue ? formatValue(currentValue) : currentValue}
      </span>

      <button
        type="button"
        disabled={!canIncrement}
        onClick={() => commit(currentValue + safeStep)}
        aria-label={incrementLabel}
        className={buttonClass(canIncrement)}
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
