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
  hasAllergyWarning?: boolean;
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

/** Dish card of the online menu with optional 4:3 photo header, typographic fallback, inline allergens, and 86'd state. */
export function DishCard({
  title,
  price,
  subtitle,
  imageUrl,
  imageAlt,
  allergens,
  hasAllergens = false,
  hasAllergyWarning = false,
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
  const hasPhoto = Boolean(imageUrl && imageUrl.trim().length > 0);
  const showAllergens = Boolean(
    hasAllergyWarning || hasAllergens || (allergens !== undefined && allergens.length > 0),
  );
  const resolvedAllergenLabel =
    allergenLabel ??
    (allergens && allergens.length > 0
      ? `Alérgenos: ${allergens.join(", ")}`
      : "Alérgenos");
  const resolvedAddLabel = addLabel ?? `Agregar ${title}`;

  const mediaAndInfo = (
    <>
      {hasPhoto ? (
        <div className="relative mb-2.5 aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
          <img
            src={imageUrl ?? undefined}
            alt={imageAlt ?? title}
            className={cn(
              "h-full w-full object-cover",
              snoozed && "grayscale opacity-65",
            )}
          />

          {badge ? (
            <span className="tabular-nums absolute top-2 left-2 inline-flex items-center rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] px-2 py-0.5 text-xs font-medium text-[var(--ink-primary)] shadow-[var(--elevation-1)]">
              {badge}
            </span>
          ) : null}

          {snoozed ? (
            <div
              role="status"
              aria-label={snoozedLabel}
              className="absolute inset-0 flex items-center justify-center bg-[var(--glass-scrim)] p-2"
            >
              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] px-2.5 py-1 text-xs font-medium text-[var(--status-danger)] shadow-[var(--elevation-1)]">
                <Ban aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>{snoozedLabel}</span>
              </span>
            </div>
          ) : null}
        </div>
      ) : badge || snoozed ? (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {badge ? (
            <span className="tabular-nums inline-flex items-center rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)]">
              {badge}
            </span>
          ) : null}

          {snoozed ? (
            <span
              role="status"
              aria-label={snoozedLabel}
              className="inline-flex items-center gap-1 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--status-danger-soft)] px-2 py-0.5 text-xs font-medium text-[var(--status-danger)]"
            >
              <Ban aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{snoozedLabel}</span>
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-1 text-left">
        <h3
          className={cn(
            "line-clamp-2 text-base font-medium leading-snug text-[var(--ink-primary)]",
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
        {showAllergens ? (
          <p
            aria-label={resolvedAllergenLabel}
            className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]"
          >
            <TriangleAlert
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]"
              strokeWidth={1.5}
            />
            <span className="line-clamp-1">{resolvedAllergenLabel}</span>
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
        "flex flex-col justify-between gap-3 p-3.5",
        "transition-[transform,background-color,opacity] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
        !isUnavailable && "spatial-hover-glass",
        snoozed && "opacity-85",
        className,
      )}
    >
      {onSelect ? (
        <button
          type="button"
          disabled={isUnavailable}
          onClick={onSelect}
          className={cn(
            "spatial-focus-ring flex w-full flex-col rounded-[var(--radius-tag)] text-left",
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
            "spatial-focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] select-none",
            "transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
            !isUnavailable
              ? "cursor-pointer border border-[var(--border-control)] bg-[var(--glass-plane-2)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary-soft)] active:bg-[var(--surface-subtle-hover)]"
              : "cursor-not-allowed border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--ink-secondary)] shadow-none",
            !isUnavailable && !reducedMotion && "active:scale-[0.96]",
          )}
        >
          <Plus aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
        </button>
      </div>
    </GlassPanel>
  );
}
