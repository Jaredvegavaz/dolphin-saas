"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "../../lib/cn";
import { SPATIAL_CRITICALLY_DAMPED, useSpatialReducedMotion } from "../../lib/motion";
import { useRevealSelected } from "../../lib/use-reveal-selected";

export interface PillBarItem {
  id: string;
  label: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface PillBarProps {
  items: PillBarItem[];
  value: string;
  onValueChange: (id: string) => void;
  ariaLabel?: string;
  wrap?: boolean;
  /** "solid" is for picking with one hand while serving; the rest of the app stays quiet. */
  emphasis?: "soft" | "solid";
  className?: string;
}

const ACTIVE_PILL_CLASS = {
  soft: "border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]",
  solid: "bg-[var(--accent-primary)]",
} as const;
const ACTIVE_TEXT_CLASS = {
  soft: "text-[var(--accent-primary)]",
  solid: "text-[var(--accent-primary-foreground)]",
} as const;

/** Horizontal filter and floor switcher with roving-tabindex keyboard support. */
export function PillBar({
  items,
  value,
  onValueChange,
  ariaLabel = "Filtros",
  wrap = false,
  emphasis = "soft",
  className,
}: PillBarProps) {
  const barId = useId();
  const rowRef = useRevealSelected<HTMLDivElement>(value);
  const reducedMotion = useSpatialReducedMotion();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pillLayoutId = `dolphin-pillbar-${barId}`;
  const activePillClass = cn(
    "pointer-events-none absolute -inset-px rounded-[var(--radius-control)]",
    ACTIVE_PILL_CLASS[emphasis],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const enabledIndices: number[] = [];
    items.forEach((item, index) => {
      if (!item.disabled) {
        enabledIndices.push(index);
      }
    });

    if (enabledIndices.length === 0) {
      return;
    }

    const currentPos = enabledIndices.indexOf(currentIndex);
    if (currentPos === -1) {
      return;
    }

    let nextIndex: number | undefined;
    if (event.key === "ArrowRight") {
      nextIndex = enabledIndices[(currentPos + 1) % enabledIndices.length];
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        enabledIndices[(currentPos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === "Home") {
      nextIndex = enabledIndices[0];
    } else if (event.key === "End") {
      nextIndex = enabledIndices[enabledIndices.length - 1];
    } else {
      return;
    }

    if (nextIndex === undefined) {
      return;
    }

    const nextItem = items[nextIndex];
    if (!nextItem) {
      return;
    }

    event.preventDefault();
    onValueChange(nextItem.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const hasSelectedEnabled = items.some((item) => item.id === value && !item.disabled);
  const firstEnabledId = items.find((item) => !item.disabled)?.id;

  return (
    <div
      ref={rowRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "no-scrollbar inline-flex max-w-full items-center gap-2 p-0.5",
        wrap ? "flex-wrap" : "overflow-x-auto",
        className,
      )}
    >
      {items.map((item, index) => {
        const isSelected = item.id === value;
        const isDisabled = Boolean(item.disabled);
        const tabIndex = isSelected || (!hasSelectedEnabled && item.id === firstEnabledId) ? 0 : -1;

        return (
          <button
            key={item.id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            disabled={isDisabled}
            tabIndex={isDisabled ? -1 : tabIndex}
            onClick={() => {
              if (!isDisabled) {
                onValueChange(item.id);
              }
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "spatial-focus-ring relative inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border px-3.5 text-sm font-medium whitespace-nowrap select-none",
              "transition-[transform,color,background-color] duration-150 ease-[var(--ease-out)]",
              isSelected
                ? cn("border-transparent", ACTIVE_TEXT_CLASS[emphasis])
                : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
              !isSelected && !isDisabled && "spatial-hover-surface cursor-pointer",
              !isDisabled && !reducedMotion && "active:scale-[0.98]",
              isDisabled && "cursor-not-allowed text-[var(--ink-muted)] opacity-60",
            )}
          >
            {isSelected ? (
              reducedMotion ? (
                <span aria-hidden="true" className={activePillClass} />
              ) : (
                <motion.span
                  aria-hidden="true"
                  layoutId={pillLayoutId}
                  transition={SPATIAL_CRITICALLY_DAMPED}
                  className={activePillClass}
                />
              )
            ) : null}

            {item.icon ? (
              <span aria-hidden="true" className="relative z-10 flex shrink-0 items-center">
                {item.icon}
              </span>
            ) : null}

            <span className="relative z-10">{item.label}</span>

            {item.count !== undefined ? (
              <span
                className={cn(
                  "tabular-nums relative z-10 inline-flex min-w-5 items-center justify-center rounded-[var(--radius-tag)] px-1.5 py-0.5 text-xs font-medium leading-none",
                  !isSelected && "text-[var(--ink-muted)]",
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
