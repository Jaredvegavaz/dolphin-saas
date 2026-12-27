"use client";

import Link from "next/link";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import { CASH_MOVEMENT_LABELS, type ActiveCashSessionItem } from "./types";

/** The open register: what should be inside, who opened it and what money moved. */
export function ActiveSessionPanel({
  session,
  timeZone,
}: {
  session: ActiveCashSessionItem;
  timeZone: string;
}) {
  const expected = session.managerLiveSummary?.expectedCashCents;
  const person = session.operatorName ?? session.openedByName;

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div>
        <p className="text-sm text-[var(--ink-secondary)]">
          {expected === undefined ? "Empezó con" : "Debe haber en efectivo"}
        </p>
        <p className="tabular-nums text-4xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          {formatCentsToMxn(expected ?? session.openingCashCents)}
        </p>
        <p className="tabular-nums mt-1 text-sm text-[var(--ink-secondary)]">
          {person} abrió la caja el{" "}
          {formatDateInTimezone(session.openedAt, timeZone, {
            weekday: "long",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
          {expected === undefined ? "" : ` con ${formatCentsToMxn(session.openingCashCents)}`}
        </p>
      </div>

      {session.draftOrdersCount > 0 ? (
        <Link
          href="/app/pedidos"
          className="spatial-focus-ring inline-flex min-h-11 items-center self-start rounded-[var(--radius-control)] text-sm font-medium text-[var(--accent-secondary)] underline-offset-4 hover:underline"
        >
          {session.draftOrdersCount === 1
            ? "Falta cobrar 1 cuenta"
            : `Falta cobrar ${session.draftOrdersCount} cuentas`}
        </Link>
      ) : null}

      {session.movements.length > 0 ? (
        <ul
          aria-label="Entradas y salidas de efectivo"
          className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]"
        >
          {session.movements.map((movement) => (
            <li key={movement.id} className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--ink-primary)]">{movement.reason}</p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {[
                    CASH_MOVEMENT_LABELS[movement.type],
                    formatDateInTimezone(movement.createdAt, timeZone, { timeStyle: "short" }),
                    movement.employeeName ?? movement.createdByName,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <span className="tabular-nums shrink-0 text-sm font-semibold whitespace-nowrap text-[var(--ink-primary)]">
                {movement.type === "CASH_IN" ? "+" : "−"}
                {formatCentsToMxn(Math.abs(movement.amountCents))}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
