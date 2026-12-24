"use client";

import { ArrowDownCircle, ArrowUpCircle, Lock } from "lucide-react";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import { Badge, Button, GlassPanel, StatusPill } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { CASH_MOVEMENT_LABELS, type ActiveCashSessionItem } from "./types";

export interface ActiveSessionPanelProps {
  session: ActiveCashSessionItem;
  timeZone: string;
  canOperateCash: boolean;
  isManager: boolean;
  onOpenMovement: () => void;
  onOpenBlindClose: () => void;
}

export function ActiveSessionPanel({
  session,
  timeZone,
  canOperateCash,
  isManager,
  onOpenMovement,
  onOpenBlindClose,
}: ActiveSessionPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-wrap items-center justify-between gap-4 p-4"
      >
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold text-[var(--ink-primary)]">
              {session.code}
            </span>
            <StatusPill variant="available">
              {esMxMessages.cash.session.statusOpen}
            </StatusPill>
            {session.draftOrdersCount > 0 ? (
              <Badge variant="warning" size="sm">
                {session.draftOrdersCount} cuenta(s) abiertas
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            Abierto{" "}
            {formatDateInTimezone(session.openedAt, timeZone, {
              dateStyle: "medium",
              timeStyle: "short",
            })}{" "}
            · Por {session.openedByName}
            {session.operatorName ? ` · Operador ${session.operatorName}` : ""}
          </p>
        </div>

        {canOperateCash ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="glass" onClick={onOpenMovement}>
              <ArrowDownCircle className="h-4 w-4" aria-hidden="true" />
              <span>Movimientos de caja</span>
            </Button>
            <Button type="button" variant="primary" onClick={onOpenBlindClose}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.cash.session.blindCount}</span>
            </Button>
          </div>
        ) : null}
      </GlassPanel>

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
          <p className="text-xs text-[var(--ink-secondary)]">
            {esMxMessages.cash.movements.title}
          </p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-[var(--ink-primary)]">
            {session.movements.length} movimiento(s)
          </p>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            {isManager && session.managerLiveSummary
              ? "Esperado en caja (Gerente)"
              : "Efectivo en caja"}
          </p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-[var(--ink-primary)]">
            {isManager && session.managerLiveSummary
              ? formatCentsToMxn(session.managerLiveSummary.expectedCashCents)
              : "Cuenta el efectivo antes de ver el esperado"}
          </p>
        </GlassPanel>
      </div>

      <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Bitácora de entradas y salidas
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
                      <p className="text-[11px] text-[var(--ink-muted)]">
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
