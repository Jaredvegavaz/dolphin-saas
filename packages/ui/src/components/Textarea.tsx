"use client";

import * as React from "react";
import { cn } from "../lib/cn";
import { useFormFieldContext } from "./FormField";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Spatial glass multiline textarea with error ring and FormField wiring. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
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
      <textarea
        ref={ref}
        id={id ?? field?.id}
        required={required ?? field?.required}
        aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
        aria-describedby={ariaDescribedBy ?? field?.describedBy}
        className={cn(
          "flex min-h-24 w-full resize-y rounded-[var(--radius-control)] border border-[var(--border-control)]",
          "bg-[var(--surface-input)] px-3.5 py-2.5 text-[length:var(--field-font-size)] leading-relaxed text-[var(--ink-primary)]",
          "shadow-[var(--glass-rim-specular)] placeholder:text-[var(--ink-muted)]",
          "transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
          "aria-[invalid=true]:border-[var(--status-danger)] aria-[invalid=true]:focus-visible:ring-[var(--status-danger)]",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    );
  },
);

Textarea.displayName = "Textarea";
