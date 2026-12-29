"use client";

import { Check } from "lucide-react";
import { Button, cn } from "@dolphin/ui";
import { isKitchenLineDone } from "@/lib/kitchen-lines";
import type { DishHolder } from "./kds-cook";
import { getLineCustomizations } from "./kds-domain-adapter";
import type { KdsTicketLineDto } from "./types";

export interface KdsTicketLineRowProps {
  line: KdsTicketLineDto;
  /** Shown above the dish when it helps to know who cooks it. */
  stationLabel: string | null;
  disabled: boolean;
  /** The order has dishes of several courses, so each one says which. */
  showsCourse: boolean;
  /** The table has not asked for this course yet. */
  isHeld: boolean;
  /** Someone at the table declared an allergy, so each dish's allergens matter now. */
  highlightAllergens: boolean;
  /** Null in kitchens where nobody takes dishes. */
  holder: DishHolder | null;
  onTake: (orderLineId: string, intent: "TAKE" | "TAKE_OVER" | "RELEASE") => void;
  /** Only for managers: opens the list of cooks. */
  onAssign?: () => void;
  onAdvance: (orderLineId: string, nextCompletedQty: number) => void;
}

export function KdsTicketLineRow({
  line,
  stationLabel,
  disabled,
  showsCourse,
  isHeld,
  highlightAllergens,
  holder,
  onTake,
  onAssign,
  onAdvance,
}: KdsTicketLineRowProps) {
  const totalQty = Math.max(1, Math.round(line.qty));
  const doneQty = Math.max(
    0,
    Math.min(totalQty, Math.round(line.completedQty)),
  );
  const isDone = isKitchenLineDone(line);
  const nextQty = isDone ? 0 : doneQty + 1;
  const isFree = holder === "free" && !isDone && !isHeld;
  const isMine = holder === "mine" && !isDone && line.takenByEmployeeId !== null;
  const isOthers = holder === "other" && !isDone;
  const canAssign = onAssign !== undefined && holder !== null && !isDone;
  const holderLabel =
    holder === null || line.takenByEmployeeId === null
      ? null
      : isDone
        ? `Lo hizo ${line.takenByName ?? "alguien más"}`
        : isMine
          ? "Lo tienes tú"
          : `Lo tiene ${line.takenByName ?? "alguien más"}`;
  const customizations = getLineCustomizations(line);

  // Only an order with an allergy needs to read what each dish carries.
  const allergens = highlightAllergens
    ? line.allergenTags.join(", ") || (line.hasMedicalAllergyWarning ? "revisar receta" : "")
    : "";
  const place = [
    stationLabel,
    line.comboName,
    showsCourse && line.courseName
      ? isHeld
        ? `${line.courseName}, espera a que lo pidan`
        : line.courseName
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <li>
      <button
        type="button"
        aria-pressed={isDone}
        disabled={disabled || isOthers}
        onClick={() => (isFree ? onTake(line.id, "TAKE") : onAdvance(line.id, nextQty))}
        className={cn(
          "spatial-focus-ring flex min-h-12 w-full items-start gap-3 rounded-[var(--radius-control)] py-1.5 text-left",
          isOthers || (isHeld && !isDone) ? "opacity-60" : "cursor-pointer",
        )}
      >
        <span
          className={cn(
            "min-w-7 text-xl font-semibold tabular-nums",
            isDone ? "text-[var(--ink-muted)]" : "text-[var(--ink-primary)]",
          )}
        >
          {totalQty}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              "text-xl leading-snug",
              isDone ? "text-[var(--ink-muted)] line-through" : "text-[var(--ink-primary)]",
            )}
          >
            {line.productNameSnapshot}
          </span>
          {customizations.length > 0 ? (
            <span className="text-base font-medium text-[var(--status-warning)]">
              {customizations.join(", ")}
            </span>
          ) : null}
          {allergens ? (
            <span
              className="text-sm font-semibold text-[var(--status-danger)]"
            >
              Alérgenos: {allergens}
            </span>
          ) : null}
          {place ? <span className="text-sm text-[var(--ink-muted)]">{place}</span> : null}
          {doneQty > 0 && !isDone ? (
            <span className="text-sm tabular-nums text-[var(--ink-secondary)]">
              {doneQty} de {totalQty} listos
            </span>
          ) : null}
          {holderLabel ? (
            <span className="text-sm font-medium text-[var(--accent-primary)]">{holderLabel}</span>
          ) : null}
        </span>

        {isFree ? (
          <span className="mt-0.5 shrink-0 text-base font-semibold text-[var(--accent-primary)]">
            Yo lo hago
          </span>
        ) : isOthers ? null : (
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-tag)] border",
              isDone
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]"
                : "border-[var(--border-control)]",
            )}
          >
            {isDone ? <Check className="h-5 w-5" /> : null}
          </span>
        )}
      </button>
      {isMine || isOthers || canAssign ? (
        <div className="flex flex-wrap gap-1 pl-7">
          {isMine || isOthers ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-label={`${isMine ? "Soltar" : "Pásamelo"}: ${line.productNameSnapshot}`}
              onClick={() => onTake(line.id, isMine ? "RELEASE" : "TAKE_OVER")}
            >
              {isMine ? "Soltar" : "Pásamelo"}
            </Button>
          ) : null}
          {canAssign ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-label={`Dárselo a otro cocinero: ${line.productNameSnapshot}`}
              onClick={onAssign}
            >
              Dárselo a…
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
