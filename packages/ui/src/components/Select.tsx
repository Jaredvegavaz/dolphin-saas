"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";
import { useFormFieldContext } from "./FormField";

export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

export type SelectTriggerProps = React.ComponentPropsWithoutRef<
  typeof SelectPrimitive.Trigger
>;

/** Spatial glass Select trigger with >= 44px touch target and FormField wiring. */
export const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  SelectTriggerProps
>(
  (
    {
      className,
      children,
      id,
      "aria-invalid": ariaInvalid,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const field = useFormFieldContext();
    const reducedMotion = useSpatialReducedMotion();

    return (
      <SelectPrimitive.Trigger
        ref={ref}
        id={id ?? field?.id}
        aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
        aria-describedby={ariaDescribedBy ?? field?.describedBy}
        className={cn(
          "flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-control)]",
          "border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2 text-left text-sm text-[var(--ink-primary)]",
          "shadow-[var(--glass-rim-specular)] data-[placeholder]:text-[var(--ink-muted)]",
          "transition-[transform,border-color,box-shadow,background-color] duration-150 ease-[var(--ease-out)]",
          "motion-reduce:transition-none motion-reduce:active:scale-100",
          !reducedMotion && "active:scale-[0.97]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
          "aria-[invalid=true]:border-[var(--status-danger)] aria-[invalid=true]:focus-visible:ring-[var(--status-danger)]",
          "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
          "[&>span]:line-clamp-1",
          className,
        )}
        {...props}
      >
        {children}
        <SelectPrimitive.Icon asChild>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]"
            aria-hidden="true"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
    );
  },
);
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

export const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn(
      "flex cursor-default items-center justify-center py-1 text-[var(--ink-secondary)]",
      className,
    )}
    {...props}
  >
    <ChevronUp className="h-4 w-4" aria-hidden="true" />
  </SelectPrimitive.ScrollUpButton>
));
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;

export const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn(
      "flex cursor-default items-center justify-center py-1 text-[var(--ink-secondary)]",
      className,
    )}
    {...props}
  >
    <ChevronDown className="h-4 w-4" aria-hidden="true" />
  </SelectPrimitive.ScrollDownButton>
));
SelectScrollDownButton.displayName =
  SelectPrimitive.ScrollDownButton.displayName;

export const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = "popper", ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        ref={ref}
        position={position}
        className={cn(
          "relative z-50 max-h-80 min-w-[8rem] overflow-hidden rounded-[var(--radius-card)]",
          "border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] text-[var(--ink-primary)]",
          "[backdrop-filter:var(--glass-blur-3)] shadow-[var(--elevation-3),var(--glass-rim-specular)]",
          "origin-[var(--radix-select-content-transform-origin)]",
          "transition-[transform,opacity] duration-150 ease-[var(--ease-out)]",
          "starting:opacity-0",
          !reducedMotion && "starting:scale-95",
          "motion-reduce:transition-none motion-reduce:starting:scale-100",
          position === "popper" &&
            "data-[side=bottom]:translate-y-1.5 data-[side=left]:-translate-x-1.5 data-[side=right]:translate-x-1.5 data-[side=top]:-translate-y-1.5",
          className,
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "p-1.5",
            position === "popper" &&
              "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]",
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
});
SelectContent.displayName = SelectPrimitive.Content.displayName;

export const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn(
      "px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)]",
      className,
    )}
    {...props}
  />
));
SelectLabel.displayName = SelectPrimitive.Label.displayName;

export const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex min-h-11 w-full cursor-pointer select-none items-center rounded-[var(--radius-control)]",
      "py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] outline-none",
      "transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
      "focus:bg-[var(--accent-secondary-soft)] focus:text-[var(--ink-primary)]",
      "data-[highlighted]:bg-[var(--accent-secondary-soft)] data-[highlighted]:text-[var(--ink-primary)]",
      "data-[state=checked]:font-medium",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className,
    )}
    {...props}
  >
    <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check
          className="h-4 w-4 text-[var(--accent-secondary)]"
          aria-hidden="true"
        />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

export const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1.5 h-px bg-[var(--border-subtle)]", className)}
    {...props}
  />
));
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;
