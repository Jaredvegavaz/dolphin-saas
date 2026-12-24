import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";

export const badgeVariants = cva(
  "tabular-nums inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] font-medium leading-none whitespace-nowrap",
  {
    variants: {
      variant: {
        available: "bg-[var(--status-available-soft)] text-[var(--ink-primary)]",
        occupied: "bg-[var(--accent-secondary-soft)] text-[var(--ink-primary)]",
        warning: "bg-[var(--status-warning-soft)] text-[var(--ink-primary)]",
        danger: "bg-[var(--status-danger-soft)] text-[var(--ink-primary)]",
        neutral: "bg-[var(--status-neutral-soft)] text-[var(--ink-secondary)]",
      },
      size: {
        sm: "px-2.5 py-1 text-xs",
        md: "px-3 py-1.5 text-sm",
      },
    },
    defaultVariants: {
      variant: "neutral",
      size: "sm",
    },
  },
);

const DOT_COLOR_MAP: Record<NonNullable<VariantProps<typeof badgeVariants>["variant"]>, string> = {
  available: "bg-[var(--status-available)]",
  occupied: "bg-[var(--accent-secondary)]",
  warning: "bg-[var(--status-warning)]",
  danger: "bg-[var(--status-danger)]",
  neutral: "bg-[var(--ink-muted)]",
};

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

/** Semantic sentence-case pill badge with tabular numbers and optional static indicator dot. */
export function Badge({
  className,
  variant = "neutral",
  size = "sm",
  dot = false,
  children,
  ...props
}: BadgeProps) {
  const resolvedVariant = variant ?? "neutral";

  return (
    <span
      className={cn(badgeVariants({ variant: resolvedVariant, size }), className)}
      {...props}
    >
      {dot ? (
        <span
          aria-hidden="true"
          className={cn(
            "h-2 w-2 shrink-0 rounded-[var(--radius-pill)]",
            DOT_COLOR_MAP[resolvedVariant],
          )}
        />
      ) : null}
      <span className="inline-flex items-center gap-1">{children}</span>
    </span>
  );
}

export type StatusPillProps = BadgeProps;

/** Semantic status pill with a static crisp indicator dot by default. */
export function StatusPill({ dot = true, ...props }: StatusPillProps) {
  return <Badge dot={dot} {...props} />;
}
