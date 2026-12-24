"use client";

import { Check } from "lucide-react";
import { cn } from "@dolphin/ui";
import { isKitchenLineDone } from "@/lib/kitchen-lines";
import { getLineCustomizations } from "./kds-domain-adapter";
import type { KdsTicketLineDto } from "./types";

export interface KdsTicketLineRowProps {
  line: KdsTicketLineDto;
  /** Shown above the dish when it helps to know who cooks it. */
  stationLabel: string | null;
  disabled: boolean;
  /** Someone at the table declared an allergy, so each dish's allergens matter now. */
  highlightAllergens: boolean;
  onAdvance: (orderLineId: string, nextCompletedQty: number) => void;
}

export function KdsTicketLineRow({
  line,
  stationLabel,
  disabled,
  highlightAllergens,
  onAdvance,
}: KdsTicketLineRowProps) {
  const totalQty = Math.max(1, Math.round(line.qty));
  const doneQty = Math.max(
    0,
    Math.min(totalQty, Math.round(line.completedQty)),
  );
  const isDone = isKitchenLineDone(line);
  const nextQty = isDone ? 0 : doneQty + 1;
  const allergenClass = cn(
    "text-xs",
    highlightAllergens
      ? "font-semibold text-[var(--status-danger)]"
      : "text-[var(--ink-secondary)]",
  );
  const customizations = getLineCustomizations(line);

  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onAdvance(line.id, nextQty)}
        className={cn(
          "spatial-focus-ring flex min-h-11 w-full cursor-pointer items-start justify-between gap-3 rounded-[var(--radius-control)] border px-3 py-2.5 text-left",
          "transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.98] motion-reduce:active:scale-100",
          isDone
            ? "border-[var(--status-available)] bg-[var(--status-available-soft)]"
            : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] spatial-hover-surface",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "tabular-nums inline-flex min-w-10 shrink-0 items-center justify-center rounded-[var(--radius-pill)] px-2 py-0.5 text-lg font-semibold",
                isDone
                  ? "bg-[var(--status-available)] text-[var(--accent-secondary-foreground)]"
                  : "bg-[var(--glass-plane-3)] text-[var(--ink-primary)]",
              )}
            >
              {totalQty}×
            </span>
            <span
              className={cn(
                "text-lg font-semibold leading-snug text-[var(--ink-primary)]",
                isDone && "line-through opacity-75",
              )}
            >
              {line.productNameSnapshot}
            </span>
          </div>

          {doneQty > 0 && !isDone ? (
            <span className="tabular-nums text-sm text-[var(--ink-secondary)]">
              {doneQty} de {totalQty} listos
            </span>
          ) : null}

          {stationLabel || line.comboName ? (
            <span className="text-sm text-[var(--ink-secondary)]">
              {[stationLabel, line.comboName].filter(Boolean).join(" · ")}
            </span>
          ) : null}

          {line.courseName ? (
            <span
              className={cn(
                "text-sm",
                line.courseFired === false
                  ? "font-semibold text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)]",
              )}
            >
              {line.courseName}
              {line.courseFired === false ? " · en espera" : ""}
            </span>
          ) : null}

          {customizations.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {customizations.map((mod, idx) => (
                <span
                  key={idx}
                  className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-2 py-0.5 text-sm font-medium text-[var(--ink-primary)]"
                >
                  {mod}
                </span>
              ))}
            </div>
          ) : null}

          {line.allergenTags.length > 0 ? (
            <span className={allergenClass}>
              Alérgenos: {line.allergenTags.join(", ")}
            </span>
          ) : line.hasMedicalAllergyWarning ? (
            <span className={allergenClass}>
              Contiene alérgenos
            </span>
          ) : null}
        </div>

        <span
          className={cn(
            "mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border",
            isDone
              ? "border-[var(--status-available)] bg-[var(--status-available)] text-[var(--accent-secondary-foreground)]"
              : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-muted)]",
          )}
          aria-hidden="true"
        >
          <Check className="h-4 w-4" />
        </span>
      </button>
    </li>
  );
}
