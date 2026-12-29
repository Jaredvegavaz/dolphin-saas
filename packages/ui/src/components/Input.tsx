"use client";

import * as React from "react";
import { cn } from "../lib/cn";
import { useFormFieldContext } from "./FormField";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Applies tabular-nums for prices, quantities, timers, and cash counts. */
  tabularNums?: boolean;
}

/** Spatial glass input field with >= 44px height and automatic FormField wiring. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type = "text",
      tabularNums = false,
      id,
      required,
      "aria-invalid": ariaInvalid,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const field = useFormFieldContext();

    return (
      <input
        ref={ref}
        id={id ?? field?.id}
        type={type}
        required={required ?? field?.required}
        aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
        aria-describedby={ariaDescribedBy ?? field?.describedBy}
        className={cn(
          "flex min-h-11 w-full rounded-[var(--radius-control)] border border-[var(--border-control)]",
          "bg-[var(--surface-input)] px-3.5 py-2 text-[length:var(--field-font-size)] text-[var(--ink-primary)]",
          "shadow-[var(--glass-rim-specular)] placeholder:text-[var(--ink-muted)]",
          "transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
          "aria-[invalid=true]:border-[var(--status-danger)] aria-[invalid=true]:focus-visible:ring-[var(--status-danger)]",
          "disabled:cursor-not-allowed disabled:opacity-50",
          tabularNums && "tabular-nums",
          className,
        )}
        {...props}
      />
    );
  },
);

Input.displayName = "Input";
