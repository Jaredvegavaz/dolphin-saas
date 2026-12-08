"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";

/** Spatial CVA variants for Dolphin buttons following DESIGN.md tokens. */
export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none",
    "transition-[transform,opacity,background-color,border-color,color,box-shadow]",
    "duration-150 ease-[var(--ease-out)]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
    "disabled:pointer-events-none disabled:opacity-50 disabled:active:scale-100",
    "motion-reduce:transition-none motion-reduce:active:scale-100",
  ].join(" "),
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)] shadow-[var(--elevation-1)] hover:bg-[var(--accent-primary-hover)] active:bg-[var(--accent-primary-active)]",
        brand:
          "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)] hover:opacity-95 active:opacity-90",
        glass:
          "border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)] [backdrop-filter:var(--glass-blur-2)] shadow-[var(--glass-rim-specular),var(--elevation-1)] hover:bg-[var(--glass-plane-3)]",
        ghost:
          "bg-transparent text-[var(--ink-primary)] hover:bg-[var(--accent-secondary-soft)] hover:text-[var(--accent-secondary)]",
        danger:
          "bg-[var(--status-danger)] text-[var(--accent-primary-foreground)] shadow-[var(--elevation-1)] hover:opacity-95 active:opacity-90",
      },
      size: {
        sm: "min-h-11 px-4 text-sm",
        md: "min-h-11 px-5 text-sm",
        lg: "min-h-12 px-6 text-base",
        icon: "h-11 w-11 p-0",
      },
      shape: {
        pill: "rounded-[var(--radius-pill)]",
        control: "rounded-[var(--radius-control)]",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
      shape: "pill",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Renders as the child element via Radix Slot without cloning DOM wrappers. */
  asChild?: boolean;
  /** Displays a spinner, sets aria-busy, and disables interaction. */
  loading?: boolean;
}

/** Tactile POS-ready button with >= 44px touch targets and spatial glass variants. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      shape,
      asChild = false,
      loading = false,
      disabled,
      type,
      children,
      ...props
    },
    ref,
  ) => {
    const reducedMotion = useSpatialReducedMotion();
    const isDisabled = Boolean(disabled || loading);

    const classes = cn(
      buttonVariants({ variant, size, shape }),
      !reducedMotion && "active:scale-[0.97]",
      className,
    );

    if (asChild) {
      return (
        <Slot
          ref={ref}
          className={classes}
          aria-busy={loading || undefined}
          aria-disabled={isDisabled || undefined}
          data-disabled={isDisabled ? "" : undefined}
          data-loading={loading ? "" : undefined}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    return (
      <button
        ref={ref}
        type={type ?? "button"}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        data-loading={loading ? "" : undefined}
        className={classes}
        {...props}
      >
        {loading ? (
          <Loader2
            className={cn(
              "h-4 w-4 shrink-0",
              !reducedMotion && "animate-spin motion-reduce:animate-none",
            )}
            aria-hidden="true"
          />
        ) : null}
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";
