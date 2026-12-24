"use client";

import { useState } from "react";
import {
  BellRing,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  PackageCheck,
  RotateCcw,
} from "lucide-react";
import { getOrderWaiterAndChannel } from "@dolphin/domain";
import { Badge, Button, GlassPanel, cn } from "@dolphin/ui";
import { formatKdsDurationMMSS } from "@/schemas/kds";
import { toDomainKdsOrder } from "./kds-domain-adapter";
import type { KdsStationTicket } from "./kds-station-view";

export interface KdsReadyDrawerProps {
  readyTickets: KdsStationTicket[];
  /** Finished here, but another kitchen has not. */
  waitingTickets: KdsStationTicket[];
  nowMs: number;
  pendingOrderId: string | null;
  onMarkDelivered: (orderId: string) => void;
  onRecallOrder: (orderId: string) => void;
  onPingWaiter: (orderId: string) => void;
}

export function KdsReadyDrawer({
  readyTickets,
  waitingTickets,
  nowMs,
  pendingOrderId,
  onMarkDelivered,
  onRecallOrder,
  onPingWaiter,
}: KdsReadyDrawerProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <GlassPanel plane={2} radius="sheet" className="overflow-hidden border border-[var(--border-subtle)]">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="spatial-focus-ring flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left spatial-hover-surface"
      >
        <div className="flex items-center gap-2.5">
          <PackageCheck
            className="h-5 w-5 text-[var(--status-available)]"
            aria-hidden="true"
          />
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            Listos sin recoger
          </span>
          <Badge variant={readyTickets.length > 0 ? "available" : "neutral"} dot>
            {readyTickets.length}
          </Badge>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
          <span>{expanded ? "Ocultar" : "Mostrar"}</span>
          {expanded ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded ? (
        <div className="border-t border-[var(--border-subtle)] px-4 py-3">
          {readyTickets.length + waitingTickets.length === 0 ? (
            <p className="py-2 text-sm text-[var(--ink-muted)]">
              No hay pedidos listos esperando recolección en barra.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {readyTickets.map(({ ticket }) => {
                const domainOrder = toDomainKdsOrder(ticket);
                const channel = getOrderWaiterAndChannel(domainOrder);
                const readySinceMs = Date.parse(ticket.readyAtIso ?? ticket.updatedAtIso);
                const waitingSeconds = Number.isFinite(readySinceMs)
                  ? Math.max(0, Math.floor((nowMs - readySinceMs) / 1000))
                  : 0;
                const isBusy = pendingOrderId === ticket.id;

                return (
                  <div
                    key={ticket.id}
                    className={cn(
                      "flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                          {channel.displayTitle}
                        </p>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          #{ticket.ticketCode || ticket.dailyFolio}
                          {channel.waiterName ? ` · ${channel.waiterName}` : ""}
                        </p>
                        {ticket.claimedByName ? (
                          <Badge variant="occupied" className="mt-1">
                            En camino: {ticket.claimedByName}
                          </Badge>
                        ) : null}
                      </div>
                      <Badge variant={waitingSeconds >= 180 ? "warning" : "available"}>
                        {formatKdsDurationMMSS(waitingSeconds)}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={isBusy}
                        onClick={() => onMarkDelivered(ticket.id)}
                        className="flex-1"
                      >
                        <CheckCheck className="h-4 w-4" aria-hidden="true" />
                        <span>Entregado</span>
                      </Button>

                      <Button
                        type="button"
                        variant="glass"
                        size="icon"
                        loading={isBusy}
                        onClick={() => onPingWaiter(ticket.id)}
                        aria-label="Llamar mesero"
                        title="Llamar mesero"
                      >
                        <BellRing className="h-4 w-4" aria-hidden="true" />
                      </Button>

                      <Button
                        type="button"
                        variant="glass"
                        size="icon"
                        loading={isBusy}
                        onClick={() => onRecallOrder(ticket.id)}
                        aria-label="Recuperar"
                        title="Regresar a preparación"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
              {waitingTickets.map(({ ticket, waitingFor }) => {
                const channel = getOrderWaiterAndChannel(toDomainKdsOrder(ticket));
                return (
                  <div
                    key={ticket.id}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                        {channel.displayTitle}
                      </p>
                      <p className="text-sm text-[var(--ink-secondary)]">
                        Falta: {waitingFor.join(", ") || "otra cocina"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="glass"
                      size="icon"
                      loading={pendingOrderId === ticket.id}
                      onClick={() => onRecallOrder(ticket.id)}
                      aria-label="Recuperar"
                      title="Regresar a preparación"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </GlassPanel>
  );
}
