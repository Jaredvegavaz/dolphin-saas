"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";
import { useFormFieldContext } from "./FormField";

export type SwitchProps = React.ComponentPropsWithoutRef<
  typeof SwitchPrimitive.Root
>;

/** Lagoon Teal toggle switch with >= 44px hit area and crisp thumb transform. */
export const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  SwitchProps
>(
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
    const reducedMotion = useSpatialReducedMotion();

    return (
      <SwitchPrimitive.Root
        ref={ref}
        id={id ?? field?.id}
        required={required ?? field?.required}
        aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
        aria-describedby={ariaDescribedBy ?? field?.describedBy}
        className={cn(
          "peer relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-[var(--radius-pill)]",
          "border border-[var(--border-subtle)] shadow-[var(--glass-rim-specular)]",
          "after:absolute after:-inset-x-0.5 after:-inset-y-2 after:content-['']",
          "data-[state=checked]:border-[var(--accent-secondary)] data-[state=checked]:bg-[var(--accent-secondary)]",
          "data-[state=unchecked]:bg-[var(--surface-input)]",
          "transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)]",
          "motion-reduce:transition-none motion-reduce:active:scale-100",
          !reducedMotion && "active:scale-[0.97]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
          "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
          className,
        )}
        {...props}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            "pointer-events-none block h-5 w-5 rounded-[var(--radius-pill)]",
            "bg-[var(--accent-primary-foreground)] shadow-[var(--elevation-1)]",
            "transition-transform duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
            "data-[state=checked]:translate-x-[23px] data-[state=unchecked]:translate-x-[3px]",
          )}
        />
      </SwitchPrimitive.Root>
    );
  },
);

Switch.displayName = SwitchPrimitive.Root.displayName;
