"use client";

import { useId, type ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "../../lib/cn";
import { SPATIAL_SPRING, useSpatialReducedMotion } from "../../lib/motion";
import { GlassPanel } from "./GlassPanel";

export interface FloatingDockItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string | number;
  href?: string;
  onSelect?: () => void;
  disabled?: boolean;
}

export interface FloatingDockProps {
  items: FloatingDockItem[];
  activeId: string;
  header?: ReactNode;
  footer?: ReactNode;
  ariaLabel?: string;
  className?: string;
}

const INDICATOR_CLASS =
  "pointer-events-none absolute inset-0 rounded-[var(--radius-card)] bg-[var(--accent-secondary-soft)] border border-[var(--border-subtle)]";

/** Detached vertical spatial capsule navigation dock with spring-animated active pill. */
export function FloatingDock({
  items,
  activeId,
  header,
  footer,
  ariaLabel = "Navegación principal",
  className,
}: FloatingDockProps) {
  const dockId = useId();
  const reducedMotion = useSpatialReducedMotion();
  const pillLayoutId = `dolphin-dock-pill-${dockId}`;

  return (
    <GlassPanel asChild plane={2} radius="sheet">
      <nav
        aria-label={ariaLabel}
        className={cn(
          "flex flex-col items-center justify-between gap-3 p-2.5",
          className,
        )}
      >
        {header ? (
          <div className="flex w-full items-center justify-center pb-1">
            {header}
          </div>
        ) : null}

        <ul className="flex flex-1 flex-col items-center gap-1.5" role="list">
          {items.map((item) => {
            const isActive = item.id === activeId;
            const isDisabled = Boolean(item.disabled);
            const itemClassName = cn(
              "spatial-focus-ring relative flex min-h-13 min-w-15 flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] px-2 py-2 text-center select-none",
              "transition-[transform,color,background-color] duration-150 ease-[var(--ease-out)]",
              isActive
                ? "text-[var(--accent-secondary)] font-semibold"
                : "text-[var(--ink-secondary)] font-medium",
              !isActive && !isDisabled && "spatial-hover-surface",
              !isDisabled && !reducedMotion && "active:scale-[0.97]",
              isDisabled && "cursor-not-allowed opacity-45",
            );

            const content = (
              <>
                {isActive ? (
                  reducedMotion ? (
                    <span aria-hidden="true" className={INDICATOR_CLASS} />
                  ) : (
                    <motion.span
                      aria-hidden="true"
                      layoutId={pillLayoutId}
                      transition={SPATIAL_SPRING}
                      className={INDICATOR_CLASS}
                    />
                  )
                ) : null}

                <span className="relative z-10 flex h-6 w-6 items-center justify-center">
                  {item.icon}
                  {item.badge !== undefined ? (
                    <span
                      className="tabular-nums absolute -top-1.5 -right-2.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary)] px-1 text-[10px] font-semibold leading-none text-[var(--accent-primary-foreground)] shadow-[var(--elevation-1)]"
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </span>

                <span className="relative z-10 max-w-16 truncate text-[11px] leading-tight">
                  {item.label}
                </span>
              </>
            );

            return (
              <li key={item.id} className="flex w-full justify-center">
                {item.href && !isDisabled ? (
                  <a
                    href={item.href}
                    onClick={item.onSelect}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={item.label}
                    title={item.label}
                    className={itemClassName}
                  >
                    {content}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={item.onSelect}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={item.label}
                    title={item.label}
                    className={itemClassName}
                  >
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {footer ? (
          <div className="flex w-full items-center justify-center pt-1">
            {footer}
          </div>
        ) : null}
      </nav>
    </GlassPanel>
  );
}
