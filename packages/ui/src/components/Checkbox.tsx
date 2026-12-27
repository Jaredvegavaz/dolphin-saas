"use client";

import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";
import { useFormFieldContext } from "./FormField";

export type CheckboxProps = React.ComponentPropsWithoutRef<
  typeof CheckboxPrimitive.Root
>;

/** Accessible Checkbox with 44x44px expanded hit target and checked/indeterminate icons. */
export const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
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
      <CheckboxPrimitive.Root
        ref={ref}
        id={id ?? field?.id}
        required={required ?? field?.required}
        aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
        aria-describedby={ariaDescribedBy ?? field?.describedBy}
        className={cn(
          "group peer relative inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md",
          "border border-[var(--border-control)] bg-[var(--surface-input)] shadow-[var(--glass-rim-specular)]",
          "after:absolute after:-inset-3 after:content-['']",
          "data-[state=checked]:border-[var(--accent-secondary)] data-[state=checked]:bg-[var(--accent-secondary)] data-[state=checked]:text-[var(--accent-secondary-foreground)]",
          "data-[state=indeterminate]:border-[var(--accent-secondary)] data-[state=indeterminate]:bg-[var(--accent-secondary)] data-[state=indeterminate]:text-[var(--accent-secondary-foreground)]",
          "transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)]",
          "motion-reduce:transition-none motion-reduce:active:scale-100",
          !reducedMotion && "active:scale-[0.97]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
          "aria-[invalid=true]:border-[var(--status-danger)] aria-[invalid=true]:focus-visible:ring-[var(--status-danger)]",
          "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
          className,
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
          <Check
            className="hidden h-3.5 w-3.5 stroke-[2.5] group-data-[state=checked]:block"
            aria-hidden="true"
          />
          <Minus
            className="hidden h-3.5 w-3.5 stroke-[2.5] group-data-[state=indeterminate]:block"
            aria-hidden="true"
          />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
    );
  },
);

Checkbox.displayName = CheckboxPrimitive.Root.displayName;
