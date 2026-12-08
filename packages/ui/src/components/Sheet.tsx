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

const SheetOpenContext = React.createContext<{ open: boolean } | null>(null);

export type SheetSide = "right" | "left" | "bottom" | "top";

export type SheetProps = React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Root
>;

/** Slide-over spatial sheet drawer built on Radix Dialog. */
export function Sheet({
  open,
  defaultOpen = false,
  onOpenChange,
  ...props
}: SheetProps): React.ReactElement {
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
    <SheetOpenContext.Provider value={contextValue}>
      <DialogPrimitive.Root
        open={isOpen}
        onOpenChange={handleOpenChange}
        {...props}
      />
    </SheetOpenContext.Provider>
  );
}

export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetPortal = DialogPrimitive.Portal;

export const SheetOverlay = React.forwardRef<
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
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName;

const SHEET_SIDE_CLASSES: Record<SheetSide, string> = {
  right:
    "inset-y-0 right-0 h-full w-full max-w-md rounded-l-[var(--radius-sheet)] border-l",
  left: "inset-y-0 left-0 h-full w-full max-w-md rounded-r-[var(--radius-sheet)] border-r",
  bottom:
    "inset-x-0 bottom-0 w-full max-h-[85dvh] rounded-t-[var(--radius-sheet)] border-t",
  top: "inset-x-0 top-0 w-full max-h-[85dvh] rounded-b-[var(--radius-sheet)] border-b",
};

const SHEET_MOTION: Record<
  SheetSide,
  {
    initial: { x?: string; y?: string; opacity: number };
    animate: { x?: number; y?: number; opacity: number };
    exit: { x?: string; y?: string; opacity: number };
  }
> = {
  right: {
    initial: { x: "100%", opacity: 0.92 },
    animate: { x: 0, opacity: 1 },
    exit: { x: "100%", opacity: 0.92 },
  },
  left: {
    initial: { x: "-100%", opacity: 0.92 },
    animate: { x: 0, opacity: 1 },
    exit: { x: "-100%", opacity: 0.92 },
  },
  bottom: {
    initial: { y: "100%", opacity: 0.92 },
    animate: { y: 0, opacity: 1 },
    exit: { y: "100%", opacity: 0.92 },
  },
  top: {
    initial: { y: "-100%", opacity: 0.92 },
    animate: { y: 0, opacity: 1 },
    exit: { y: "-100%", opacity: 0.92 },
  },
};

export interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Viewport edge from which the sheet enters and exits symmetrically. */
  side?: SheetSide;
  /** Hides the default top-right 44x44px close button. */
  hideCloseButton?: boolean;
  /** Accessible label for the close button. */
  closeLabel?: string;
}

/** Spatial plane-3 drawer panel with symmetric spring enter/exit and reduced-motion crossfade. */
export const SheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(
  (
    {
      side = "right",
      className,
      children,
      hideCloseButton = false,
      closeLabel = "Cerrar",
      forceMount,
      ...props
    },
    ref,
  ) => {
    const context = React.useContext(SheetOpenContext);
    const reducedMotion = useSpatialReducedMotion();
    const isVisible = forceMount || (context ? context.open : true);
    const motionConfig = SHEET_MOTION[side];

    const panel = (
      <SheetPortal forceMount={context ? true : forceMount}>
        <SheetOverlay />
        <DialogPrimitive.Content
          ref={ref}
          forceMount={context ? true : forceMount}
          asChild
          {...props}
        >
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : motionConfig.initial}
            animate={reducedMotion ? { opacity: 1 } : motionConfig.animate}
            exit={reducedMotion ? { opacity: 0 } : motionConfig.exit}
            transition={
              reducedMotion
                ? SPATIAL_REDUCED_TRANSITION
                : SPATIAL_CRITICALLY_DAMPED
            }
            className={cn(
              "fixed z-50 flex flex-col overflow-y-auto border-[var(--border-subtle)]",
              "bg-[var(--glass-plane-3)] [backdrop-filter:var(--glass-blur-3)] p-6",
              "text-[var(--ink-primary)] shadow-[var(--elevation-3),var(--glass-rim-specular)]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)]",
              SHEET_SIDE_CLASSES[side],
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
      </SheetPortal>
    );

    if (!context) {
      return panel;
    }

    return <AnimatePresence>{isVisible ? panel : null}</AnimatePresence>;
  },
);
SheetContent.displayName = DialogPrimitive.Content.displayName;

export function SheetHeader({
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

export function SheetFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={cn(
        "mt-auto flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

export const SheetTitle = React.forwardRef<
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
SheetTitle.displayName = DialogPrimitive.Title.displayName;

export const SheetDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm leading-relaxed text-[var(--ink-secondary)]", className)}
    {...props}
  />
));
SheetDescription.displayName = DialogPrimitive.Description.displayName;
