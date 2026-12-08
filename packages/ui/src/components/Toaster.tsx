"use client";

import * as React from "react";
import {
  Toaster as SonnerToaster,
  toast,
  useSonner,
  type ExternalToast,
  type ToasterProps,
} from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
} from "lucide-react";
import { cn } from "../lib/cn";

export { toast, useSonner };
export type { ExternalToast, ToasterProps };

/** Spatial glass Toaster mounted once at root layout, elevated above modals (z-100). */
export function Toaster({
  theme = "system",
  richColors = true,
  offset = 24,
  mobileOffset = 16,
  className,
  style,
  toastOptions,
  icons,
  ...props
}: ToasterProps): React.ReactElement {
  return (
    <SonnerToaster
      theme={theme}
      richColors={richColors}
      offset={offset}
      mobileOffset={mobileOffset}
      className={cn("z-[100]", className)}
      style={{ zIndex: 100, ...style }}
      icons={{
        success: (
          <CheckCircle2
            className="h-5 w-5 text-[var(--status-available)]"
            aria-hidden="true"
          />
        ),
        warning: (
          <AlertTriangle
            className="h-5 w-5 text-[var(--status-warning)]"
            aria-hidden="true"
          />
        ),
        error: (
          <AlertCircle
            className="h-5 w-5 text-[var(--status-danger)]"
            aria-hidden="true"
          />
        ),
        info: (
          <Info
            className="h-5 w-5 text-[var(--accent-secondary)]"
            aria-hidden="true"
          />
        ),
        loading: (
          <Loader2
            className="h-5 w-5 animate-spin motion-reduce:animate-none text-[var(--accent-secondary)]"
            aria-hidden="true"
          />
        ),
        ...icons,
      }}
      toastOptions={{
        ...toastOptions,
        style: {
          background: "var(--glass-plane-3)",
          color: "var(--ink-primary)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--elevation-3), var(--glass-rim-specular)",
          backdropFilter: "var(--glass-blur-3)",
          borderRadius: "var(--radius-card)",
          fontFamily: "var(--font-sans)",
          ...toastOptions?.style,
        },
        classNames: {
          title: "!font-medium !text-[var(--ink-primary)]",
          description: "!text-[var(--ink-secondary)]",
          actionButton:
            "!min-h-11 !rounded-[var(--radius-pill)] !bg-[var(--accent-primary)] !px-4 !text-sm !font-medium !text-[var(--accent-primary-foreground)]",
          cancelButton:
            "!min-h-11 !rounded-[var(--radius-pill)] !border !border-[var(--border-subtle)] !bg-[var(--glass-plane-2)] !px-4 !text-sm !font-medium !text-[var(--ink-primary)]",
          closeButton:
            "!border-[var(--border-subtle)] !bg-[var(--glass-plane-3)] !text-[var(--ink-secondary)]",
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
}
