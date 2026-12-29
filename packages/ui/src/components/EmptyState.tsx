import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface EmptyStateProps {
  icon?: ReactNode;
  media?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/** Calm empty state supporting custom icons, media previews, and primary action slots. */
export function EmptyState({
  icon,
  media,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-6 py-10 text-center",
        className,
      )}
    >
      {media ? (
        <div className="overflow-hidden rounded-[var(--radius-card)]">
          {media}
        </div>
      ) : icon ? (
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-sheet)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
        >
          {icon}
        </div>
      ) : null}

      <div className="flex max-w-sm flex-col gap-1.5">
        <h2 className="font-sans text-lg font-semibold leading-snug tracking-[-0.015em] text-[var(--ink-primary)]">
          {title}
        </h2>
        {description ? (
          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            {description}
          </p>
        ) : null}
      </div>

      {action ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
          {action}
        </div>
      ) : null}
    </div>
  );
}
