"use client";

import { Ban, Plus, TriangleAlert } from "lucide-react";
import { cn } from "../../lib/cn";
import { useSpatialReducedMotion } from "../../lib/motion";
import { GlassPanel } from "../spatial/GlassPanel";

export interface DishCardProps {
  title: string;
  price: string;
  subtitle?: string;
  imageUrl?: string | null;
  imageAlt?: string;
  allergens?: readonly string[];
  hasAllergens?: boolean;
  allergenLabel?: string;
  snoozed?: boolean;
  snoozedLabel?: string;
  addLabel?: string;
  badge?: string;
  disabled?: boolean;
  onAdd?: () => void;
  onSelect?: () => void;
  className?: string;
}

function getDishMonogram(title: string): string {
  const words = title
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);

  if (words.length === 0) {
    return "DP";
  }
  if (words.length === 1) {
    return (words[0] ?? "DP").slice(0, 2).toUpperCase();
  }
  const first = words[0]?.[0] ?? "";
  const second = words[1]?.[0] ?? "";
  return `${first}${second}`.toUpperCase() || "DP";
}

/** Spatial Reef + Aero glass product tile with 4:3 photo/monogram, allergens, and 86'd snooze state. */
export function DishCard({
  title,
  price,
  subtitle,
  imageUrl,
  imageAlt,
  allergens,
  hasAllergens = false,
  allergenLabel,
  snoozed = false,
  snoozedLabel = "Agotado",
  addLabel,
  badge,
  disabled = false,
  onAdd,
  onSelect,
  className,
}: DishCardProps) {
  const reducedMotion = useSpatialReducedMotion();
  const isUnavailable = snoozed || disabled;
  const showAllergens = hasAllergens || (allergens !== undefined && allergens.length > 0);
  const resolvedAllergenLabel =
    allergenLabel ??
    (allergens && allergens.length > 0
      ? `Alérgenos: ${allergens.join(", ")}`
      : "Contiene alérgenos");
  const resolvedAddLabel = addLabel ?? `Agregar ${title}`;
  const monogram = getDishMonogram(title);

  const mediaAndInfo = (
    <>
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={imageAlt ?? title}
            loading="lazy"
            className={cn(
              "h-full w-full object-cover",
              snoozed && "grayscale opacity-65",
            )}
          />
        ) : (
          <div
            aria-hidden="true"
            className={cn(
              "flex h-full w-full items-center justify-center bg-[var(--accent-secondary-soft)] text-2xl font-semibold tracking-[-0.02em] text-[var(--accent-secondary)] select-none",
              snoozed && "opacity-60",
            )}
          >
            {monogram}
          </div>
        )}

        {badge ? (
          <span className="tabular-nums absolute top-2 left-2 inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)] shadow-[var(--elevation-1)]">
            {badge}
          </span>
        ) : null}

        {showAllergens ? (
          <span
            role="img"
            aria-label={resolvedAllergenLabel}
            title={resolvedAllergenLabel}
            className="absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--status-warning-soft)] text-[var(--status-warning)] shadow-[var(--elevation-1)] backdrop-blur-md"
          >
            <TriangleAlert aria-hidden="true" className="h-4 w-4" />
          </span>
        ) : null}

        {snoozed ? (
          <div
            role="status"
            aria-label={snoozedLabel}
            className="absolute inset-0 flex items-center justify-center bg-[var(--glass-scrim)] p-2"
          >
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] px-3 py-1 text-xs font-semibold text-[var(--status-danger)] shadow-[var(--elevation-1)]">
              <Ban aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{snoozedLabel}</span>
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-0.5 pt-2.5 text-left">
        <h3
          className={cn(
            "line-clamp-2 text-sm font-semibold leading-snug text-[var(--ink-primary)]",
            snoozed && "text-[var(--ink-muted)]",
          )}
        >
          {title}
        </h3>
        {subtitle ? (
          <p className="line-clamp-1 text-xs text-[var(--ink-secondary)]">
            {subtitle}
          </p>
        ) : null}
      </div>
    </>
  );

  return (
    <GlassPanel
      plane={2}
      radius="card"
      data-snoozed={snoozed ? "true" : undefined}
      className={cn(
        "flex flex-col justify-between gap-3 p-3",
        "transition-[transform,background-color,opacity] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
        !isUnavailable && "spatial-hover-glass",
        snoozed && "opacity-80",
        className,
      )}
    >
      {onSelect ? (
        <button
          type="button"
          disabled={isUnavailable}
          onClick={onSelect}
          className={cn(
            "spatial-focus-ring flex w-full flex-col rounded-[var(--radius-control)] text-left",
            !isUnavailable ? "cursor-pointer" : "cursor-not-allowed",
          )}
        >
          {mediaAndInfo}
        </button>
      ) : (
        <div className="flex w-full flex-col">{mediaAndInfo}</div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <span
          className={cn(
            "tabular-nums text-base font-semibold text-[var(--ink-primary)]",
            snoozed && "text-[var(--ink-muted)] line-through",
          )}
        >
          {price}
        </span>

        <button
          type="button"
          disabled={isUnavailable}
          onClick={onAdd}
          aria-label={resolvedAddLabel}
          className={cn(
            "spatial-focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)] shadow-[var(--elevation-1)] select-none",
            "transition-[transform,background-color,opacity] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
            !isUnavailable && "spatial-hover-cta cursor-pointer",
            !isUnavailable && !reducedMotion && "active:scale-[0.95]",
            isUnavailable && "cursor-not-allowed opacity-40",
          )}
        >
          <Plus aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
    </GlassPanel>
  );
}
