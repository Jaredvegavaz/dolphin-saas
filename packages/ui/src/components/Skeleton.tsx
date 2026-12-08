import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";

export type SkeletonRadius = "window" | "sheet" | "card" | "control" | "pill";

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  rounded?: SkeletonRadius;
}

const RADIUS_CLASS_MAP: Record<SkeletonRadius, string> = {
  window: "rounded-[var(--radius-window)]",
  sheet: "rounded-[var(--radius-sheet)]",
  card: "rounded-[var(--radius-card)]",
  control: "rounded-[var(--radius-control)]",
  pill: "rounded-[var(--radius-pill)]",
};

/** Glass-compatible loading placeholder that respects prefers-reduced-motion. */
export function Skeleton({
  rounded = "control",
  className,
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "spatial-skeleton border border-[var(--border-subtle)] bg-[var(--surface-subtle)]",
        RADIUS_CLASS_MAP[rounded],
        className,
      )}
      {...props}
    />
  );
}
