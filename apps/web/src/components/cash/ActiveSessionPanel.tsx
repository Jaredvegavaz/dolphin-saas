"use client";

import Link from "next/link";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import { GlassPanel, StatusPill } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { CASH_MOVEMENT_LABELS, type ActiveCashSessionItem } from "./types";

export interface ActiveSessionPanelProps {
  session: ActiveCashSessionItem;
  timeZone: string;
  isManager: boolean;
}

export function ActiveSessionPanel({
  session,
  timeZone,
  isManager,
}: ActiveSessionPanelProps) {
  const netMovementCents = session.movements.reduce(
    (sum, mov) => sum + (mov.type === "CASH_IN" ? 1 : -1) * Math.abs(mov.amountCents),
    0,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--ink-secondary)]">
        <StatusPill variant="available">Abierta</StatusPill>
        <span>
          Desde{" "}
          {formatDateInTimezone(session.openedAt, timeZone, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
          {" · "}
          {session.operatorName ?? session.openedByName}
        </span>
        {session.draftOrdersCount > 0 ? (
          <Link
            href="/app/pedidos"
            className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] font-medium text-[var(--accent-secondary)] underline-offset-4 hover:underline"
          >
            {session.draftOrdersCount === 1
              ? "1 cuenta por cobrar"
              : `${session.draftOrdersCount} cuentas por cobrar`}
          </Link>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            {esMxMessages.cash.session.openingFloat}
          </p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(session.openingCashCents)}
          </p>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Entradas y salidas</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(netMovementCents, { showPlusSign: true })}
          </p>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            {isManager && session.managerLiveSummary
              ? "Debe haber en caja"
              : "Efectivo en caja"}
          </p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-[var(--ink-primary)]">
            {isManager && session.managerLiveSummary
              ? formatCentsToMxn(session.managerLiveSummary.expectedCashCents)
              : "Se revela al cerrar"}
          </p>
        </GlassPanel>
      </div>

      <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Movimientos de efectivo
        </h2>
        {session.movements.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">
            {esMxMessages.cash.movements.empty}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {session.movements.map((mov) => {
              const isIn = mov.type === "CASH_IN";
              return (
                <div
                  key={mov.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    {isIn ? (
                      <ArrowDownCircle
                        className="h-4 w-4 text-[var(--status-available)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <ArrowUpCircle
                        className="h-4 w-4 text-[var(--status-danger)]"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-[var(--ink-primary)]">
                        {mov.reason}
                      </p>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {CASH_MOVEMENT_LABELS[mov.type]} ·{" "}
                        {formatDateInTimezone(mov.createdAt, timeZone, {
                          timeStyle: "short",
                        })}
                        {mov.employeeName
                          ? ` · ${mov.employeeName}`
                          : mov.createdByName
                            ? ` · ${mov.createdByName}`
                            : ""}
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                    {isIn ? "+" : "-"}
                    {formatCentsToMxn(Math.abs(mov.amountCents))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
