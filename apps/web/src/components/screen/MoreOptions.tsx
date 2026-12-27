"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@dolphin/ui";

/** Collapsed area for advanced fields. Fields stay mounted, so their values are always sent. */
export function MoreOptions({
  title = "Más opciones",
  hint,
  hasErrors = false,
  children,
}: {
  title?: string;
  hint: string;
  /** Keeps the area open while one of its fields needs a correction. */
  hasErrors?: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const open = expanded || hasErrors;
  const contentId = useId();

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setExpanded(!open)}
        className="spatial-focus-ring flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3.5 py-2 text-left"
      >
        <span className="flex flex-col">
          <span className="text-sm font-medium text-[var(--ink-primary)]">{title}</span>
          <span className="text-xs text-[var(--ink-secondary)]">{hint}</span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[var(--ink-secondary)] transition-transform duration-150 motion-reduce:transition-none",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      <div id={contentId} hidden={!open} className={cn(open && "flex flex-col gap-4")}>
        {children}
      </div>
    </div>
  );
}
