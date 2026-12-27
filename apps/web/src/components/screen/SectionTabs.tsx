import Link from "next/link";
import { cn } from "@dolphin/ui";

export interface Section {
  id: string;
  href: string;
  label: string;
}

/** Screens that share one entry of the menu. With a single one there is nothing to choose. */
export function SectionTabs({
  label,
  sections,
  active,
}: {
  label: string;
  sections: readonly Section[];
  active: string;
}) {
  if (sections.length < 2) return null;
  return (
    <nav
      aria-label={label}
      className="no-scrollbar flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)]"
    >
      {sections.map((section) => (
        <Link
          key={section.id}
          href={section.href}
          aria-current={section.id === active ? "page" : undefined}
          className={cn(
            "spatial-focus-ring -mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm whitespace-nowrap",
            section.id === active
              ? "border-[var(--accent-primary)] font-semibold text-[var(--ink-primary)]"
              : "border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
          )}
        >
          {section.label}
        </Link>
      ))}
    </nav>
  );
}
