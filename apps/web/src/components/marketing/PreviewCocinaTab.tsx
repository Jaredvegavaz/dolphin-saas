"use client";

import { AlertTriangle } from "lucide-react";
import { Button, StatusPill } from "@dolphin/ui";
import type { KdsTicketState, SampleKdsTicket } from "./preview-data";

export interface PreviewCocinaTabProps {
  tickets: readonly SampleKdsTicket[];
  ticketStates: Record<string, KdsTicketState>;
  onCycleTicketState: (ticketId: string) => void;
}

const KDS_STATUS_LABELS: Record<
  KdsTicketState,
  { label: string; variant: "neutral" | "warning" | "available"; action: string }
> = {
  pending: {
    label: "Por iniciar",
    variant: "neutral",
    action: "Iniciar preparación",
  },
  inProgress: {
    label: "En preparación",
    variant: "warning",
    action: "Marcar listo",
  },
  ready: {
    label: "Listo",
    variant: "available",
    action: "Recuperar",
  },
};

/** Interactive Spatial Dark KDS station preview. */
export function PreviewCocinaTab({
  tickets,
  ticketStates,
  onCycleTicketState,
}: PreviewCocinaTabProps) {
  return (
    <div
      data-theme="spatial-dark"
      className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--canvas-base)] p-3.5 text-[var(--ink-primary)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-[var(--ink-primary)]">
          Estación Cocina
        </span>
        <span className="tabular-nums font-mono text-xs text-[var(--ink-muted)]">
          {tickets.length} comandas
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {tickets.map((ticket) => {
          const state = ticketStates[ticket.id] ?? ticket.initialState;
          const statusMeta = KDS_STATUS_LABELS[state];
          return (
            <div
              key={ticket.id}
              className="flex min-w-0 flex-col justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] p-3"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[var(--ink-primary)]">
                    {ticket.folio}
                  </span>
                  <span className="tabular-nums font-mono text-xs text-[var(--ink-secondary)]">
                    {ticket.elapsed}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <StatusPill variant={statusMeta.variant} size="sm">
                    {statusMeta.label}
                  </StatusPill>
                  {ticket.allergyNote ? (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--status-danger-soft)] px-2.5 py-1 text-xs font-medium leading-none text-[var(--ink-primary)]">
                      <AlertTriangle
                        className="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-[var(--status-danger)]"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>{ticket.allergyNote}</span>
                    </span>
                  ) : null}
                </div>

                <ul className="flex flex-col gap-1 border-t border-[var(--border-subtle)] pt-2">
                  {ticket.lines.map((line) => (
                    <li
                      key={line}
                      className="text-xs text-[var(--ink-secondary)]"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                variant={state === "ready" ? "glass" : "primary"}
                size="sm"
                shape="control"
                className="w-full"
                onClick={() => onCycleTicketState(ticket.id)}
              >
                {statusMeta.action}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
