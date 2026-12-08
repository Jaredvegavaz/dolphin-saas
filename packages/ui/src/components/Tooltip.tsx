"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";

export type TooltipProviderProps = React.ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Provider
>;

/** TooltipProvider tuned with Emil Kowalski's initial delay + instant subsequent hover skip. */
export function TooltipProvider({
  delayDuration = 350,
  skipDelayDuration = 200,
  ...props
}: TooltipProviderProps): React.ReactElement {
  return (
    <TooltipPrimitive.Provider
      delayDuration={delayDuration}
      skipDelayDuration={skipDelayDuration}
      {...props}
    />
  );
}

export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          "z-50 overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)]",
          "bg-[var(--glass-plane-3)] [backdrop-filter:var(--glass-blur-3)]",
          "px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)]",
          "shadow-[var(--elevation-2),var(--glass-rim-specular)]",
          "origin-[var(--radix-tooltip-content-transform-origin)]",
          "transition-[transform,opacity] duration-[125ms] ease-[var(--ease-out)]",
          "data-[state=instant-open]:duration-0",
          "starting:opacity-0",
          !reducedMotion && "starting:scale-[0.97]",
          "motion-reduce:transition-none motion-reduce:starting:scale-100",
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
});

TooltipContent.displayName = TooltipPrimitive.Content.displayName;
