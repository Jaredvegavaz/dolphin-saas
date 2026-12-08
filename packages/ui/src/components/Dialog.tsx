"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "../lib/cn";
import {
  SPATIAL_CRITICALLY_DAMPED,
  SPATIAL_REDUCED_TRANSITION,
  useSpatialReducedMotion,
} from "../lib/motion";

const DialogOpenContext = React.createContext<{ open: boolean } | null>(null);

export type DialogProps = React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Root
>;

/** Centered modal dialog tracking open state for spring enter/exit transitions. */
export function Dialog({
  open,
  defaultOpen = false,
  onOpenChange,
  ...props
}: DialogProps): React.ReactElement {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [isControlled, onOpenChange],
  );

  const contextValue = React.useMemo(() => ({ open: isOpen }), [isOpen]);

  return (
    <DialogOpenContext.Provider value={contextValue}>
      <DialogPrimitive.Root
        open={isOpen}
        onOpenChange={handleOpenChange}
        {...props}
      />
    </DialogOpenContext.Provider>
  );
}

export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay ref={ref} asChild {...props}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={SPATIAL_REDUCED_TRANSITION}
      className={cn(
        "fixed inset-0 z-50 bg-[var(--glass-scrim)] [backdrop-filter:var(--glass-blur-1)]",
        className,
      )}
    />
  </DialogPrimitive.Overlay>
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Hides the default top-right 44x44px close button. */
  hideCloseButton?: boolean;
  /** Accessible label for the close button. */
  closeLabel?: string;
}

/** Spatial plane-3 centered dialog panel with scale(0.95) -> 1 spring entrance. */
export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(
  (
    {
      className,
      children,
      hideCloseButton = false,
      closeLabel = "Cerrar",
      forceMount,
      style,
      ...props
    },
    ref,
  ) => {
    const context = React.useContext(DialogOpenContext);
    const reducedMotion = useSpatialReducedMotion();
    const isVisible = forceMount || (context ? context.open : true);

    const panel = (
      <DialogPortal forceMount={context ? true : forceMount}>
        <DialogOverlay />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogPrimitive.Content
            ref={ref}
            forceMount={context ? true : forceMount}
            asChild
            {...props}
          >
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
              transition={
                reducedMotion
                  ? SPATIAL_REDUCED_TRANSITION
                  : SPATIAL_CRITICALLY_DAMPED
              }
              style={{ ...style, transformOrigin: "center" }}
              className={cn(
                "pointer-events-auto relative z-50 w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto",
                "rounded-[var(--radius-sheet)] border border-[var(--border-subtle)]",
                "bg-[var(--glass-plane-3)] [backdrop-filter:var(--glass-blur-3)] p-6",
                "text-[var(--ink-primary)] shadow-[var(--elevation-3),var(--glass-rim-specular)]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)]",
                className,
              )}
            >
              {children}
              {!hideCloseButton ? (
                <DialogPrimitive.Close
                  className={cn(
                    "absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center",
                    "rounded-[var(--radius-pill)] text-[var(--ink-secondary)]",
                    "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]",
                    "motion-reduce:transition-none motion-reduce:active:scale-100",
                    !reducedMotion && "active:scale-[0.97]",
                    "hover:bg-[var(--accent-secondary-soft)] hover:text-[var(--ink-primary)]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas-base)]",
                  )}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                  <span className="sr-only">{closeLabel}</span>
                </DialogPrimitive.Close>
              ) : null}
            </motion.div>
          </DialogPrimitive.Content>
        </div>
      </DialogPortal>
    );

    if (!context) {
      return panel;
    }

    return <AnimatePresence>{isVisible ? panel : null}</AnimatePresence>;
  },
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={cn("flex flex-col gap-1.5 pr-10 text-left", className)}
      {...props}
    />
  );
}

export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={cn(
        "mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-snug tracking-tight text-[var(--ink-primary)]",
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm leading-relaxed text-[var(--ink-secondary)]", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;
