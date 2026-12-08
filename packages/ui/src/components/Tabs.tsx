"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";

export const Tabs = TabsPrimitive.Root;

export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-pill)]",
      "border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] p-1 text-[var(--ink-secondary)]",
      "[backdrop-filter:var(--glass-blur-2)] shadow-[var(--glass-rim-specular),var(--elevation-1)]",
      className,
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-[var(--radius-pill)]",
        "px-4 py-2 text-sm font-medium text-[var(--ink-secondary)] select-none",
        "transition-[transform,background-color,color,box-shadow] duration-150 ease-[var(--ease-out)]",
        "motion-reduce:transition-none motion-reduce:active:scale-100",
        !reducedMotion && "active:scale-[0.97]",
        "hover:text-[var(--ink-primary)]",
        "data-[state=active]:bg-[var(--accent-secondary)] data-[state=active]:text-[var(--accent-secondary-foreground)] data-[state=active]:shadow-[var(--elevation-1)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
        "disabled:pointer-events-none disabled:opacity-50 disabled:active:scale-100",
        className,
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-3 rounded-[var(--radius-card)]",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;
