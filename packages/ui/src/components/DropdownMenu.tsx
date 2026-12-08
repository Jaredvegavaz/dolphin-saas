"use client";

import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight, Circle } from "lucide-react";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;
export const DropdownMenuPortal = DropdownMenuPrimitive.Portal;
export const DropdownMenuSub = DropdownMenuPrimitive.Sub;
export const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

export interface DropdownMenuSubTriggerProps
  extends React.ComponentPropsWithoutRef<
    typeof DropdownMenuPrimitive.SubTrigger
  > {
  inset?: boolean;
}

export const DropdownMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubTrigger>,
  DropdownMenuSubTriggerProps
>(({ className, inset, children, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <DropdownMenuPrimitive.SubTrigger
      ref={ref}
      className={cn(
        "flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-[var(--radius-control)]",
        "px-3 py-2 text-sm text-[var(--ink-primary)] outline-none",
        "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]",
        "motion-reduce:transition-none motion-reduce:active:scale-100",
        !reducedMotion && "active:scale-[0.97]",
        "focus:bg-[var(--accent-secondary-soft)] data-[highlighted]:bg-[var(--accent-secondary-soft)]",
        "data-[state=open]:bg-[var(--accent-secondary-soft)]",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        inset && "pl-9",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRight
        className="ml-auto h-4 w-4 text-[var(--ink-secondary)]"
        aria-hidden="true"
      />
    </DropdownMenuPrimitive.SubTrigger>
  );
});
DropdownMenuSubTrigger.displayName =
  DropdownMenuPrimitive.SubTrigger.displayName;

export const DropdownMenuSubContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubContent>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <DropdownMenuPrimitive.SubContent
      ref={ref}
      className={cn(
        "z-50 min-w-[10rem] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)]",
        "bg-[var(--glass-plane-3)] [backdrop-filter:var(--glass-blur-3)] p-1.5 text-[var(--ink-primary)]",
        "shadow-[var(--elevation-3),var(--glass-rim-specular)]",
        "origin-[var(--radix-dropdown-menu-content-transform-origin)]",
        "transition-[transform,opacity] duration-150 ease-[var(--ease-out)]",
        "starting:opacity-0",
        !reducedMotion && "starting:scale-95",
        "motion-reduce:transition-none motion-reduce:starting:scale-100",
        className,
      )}
      {...props}
    />
  );
});
DropdownMenuSubContent.displayName =
  DropdownMenuPrimitive.SubContent.displayName;

export const DropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-[12rem] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)]",
          "bg-[var(--glass-plane-3)] [backdrop-filter:var(--glass-blur-3)] p-1.5 text-[var(--ink-primary)]",
          "shadow-[var(--elevation-3),var(--glass-rim-specular)]",
          "origin-[var(--radix-dropdown-menu-content-transform-origin)]",
          "transition-[transform,opacity] duration-150 ease-[var(--ease-out)]",
          "starting:opacity-0",
          !reducedMotion && "starting:scale-95",
          "motion-reduce:transition-none motion-reduce:starting:scale-100",
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
});
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName;

export interface DropdownMenuItemProps
  extends React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> {
  inset?: boolean;
  destructive?: boolean;
}

export const DropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  DropdownMenuItemProps
>(({ className, inset, destructive = false, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <DropdownMenuPrimitive.Item
      ref={ref}
      className={cn(
        "relative flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-[var(--radius-control)]",
        "px-3 py-2 text-sm outline-none",
        "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]",
        "motion-reduce:transition-none motion-reduce:active:scale-100",
        !reducedMotion && "active:scale-[0.97]",
        destructive
          ? "text-[var(--status-danger)] focus:bg-[var(--status-danger-soft)] data-[highlighted]:bg-[var(--status-danger-soft)]"
          : "text-[var(--ink-primary)] focus:bg-[var(--accent-secondary-soft)] data-[highlighted]:bg-[var(--accent-secondary-soft)]",
        "focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)]",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        inset && "pl-9",
        className,
      )}
      {...props}
    />
  );
});
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;

export const DropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <DropdownMenuPrimitive.CheckboxItem
      ref={ref}
      checked={checked}
      className={cn(
        "relative flex min-h-11 cursor-pointer select-none items-center rounded-[var(--radius-control)]",
        "py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] outline-none",
        "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]",
        "motion-reduce:transition-none motion-reduce:active:scale-100",
        !reducedMotion && "active:scale-[0.97]",
        "focus:bg-[var(--accent-secondary-soft)] data-[highlighted]:bg-[var(--accent-secondary-soft)]",
        "focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)]",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <Check
            className="h-4 w-4 text-[var(--accent-secondary)]"
            aria-hidden="true"
          />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
});
DropdownMenuCheckboxItem.displayName =
  DropdownMenuPrimitive.CheckboxItem.displayName;

export const DropdownMenuRadioItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <DropdownMenuPrimitive.RadioItem
      ref={ref}
      className={cn(
        "relative flex min-h-11 cursor-pointer select-none items-center rounded-[var(--radius-control)]",
        "py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] outline-none",
        "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]",
        "motion-reduce:transition-none motion-reduce:active:scale-100",
        !reducedMotion && "active:scale-[0.97]",
        "focus:bg-[var(--accent-secondary-soft)] data-[highlighted]:bg-[var(--accent-secondary-soft)]",
        "focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)]",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <Circle
            className="h-2.5 w-2.5 fill-[var(--accent-secondary)] text-[var(--accent-secondary)]"
            aria-hidden="true"
          />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
});
DropdownMenuRadioItem.displayName = DropdownMenuPrimitive.RadioItem.displayName;

export interface DropdownMenuLabelProps
  extends React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label> {
  inset?: boolean;
}

export const DropdownMenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Label>,
  DropdownMenuLabelProps
>(({ className, inset, ...props }, ref) => (
  <DropdownMenuPrimitive.Label
    ref={ref}
    className={cn(
      "px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)]",
      inset && "pl-9",
      className,
    )}
    {...props}
  />
));
DropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName;

export const DropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1.5 h-px bg-[var(--border-subtle)]", className)}
    {...props}
  />
));
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName;

export function DropdownMenuShortcut({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>): React.ReactElement {
  return (
    <span
      className={cn(
        "ml-auto font-[var(--font-mono)] text-xs text-[var(--ink-muted)]",
        className,
      )}
      {...props}
    />
  );
}
