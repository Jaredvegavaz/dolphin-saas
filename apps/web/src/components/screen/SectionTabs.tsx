"use client";

import Link from "next/link";
import { cn, useRevealSelected } from "@dolphin/ui";

export interface Section {
  id: string;
  href: string;
  label: string;
  count?: number;
  /** For a section already on screen: switches at once instead of loading the page again. */
  onSelect?: () => void;
}

/**
 * The parts of one menu entry, always in the same place: a single row under the title.
 * With one part there is nothing to choose, so nothing shows.
 */
export function SectionTabs({
  label,
  sections,
  active,
}: {
  label: string;
  sections: readonly Section[];
  active: string;
}) {
  const rowRef = useRevealSelected<HTMLElement>(active);
  if (sections.length < 2) return null;
  return (
    <nav
      ref={rowRef}
      aria-label={label}
      className="no-scrollbar flex max-w-full items-center gap-2 self-start overflow-x-auto p-0.5"
    >
      {sections.map((section) => {
        const isActive = section.id === active;
        return (
          <Link
            key={section.id}
            href={section.href}
            aria-current={isActive ? "page" : undefined}
            onClick={(event) => {
              if (!section.onSelect || event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              section.onSelect();
              // Keeps the section when the page is reloaded or shared.
              window.history.replaceState(null, "", section.href);
            }}
            className={cn(
              "spatial-focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-control)] border px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150",
              isActive
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                : "spatial-hover-surface border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
            )}
          >
            {section.label}
            {section.count ? (
              <span className="tabular-nums text-xs leading-none">{section.count}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
