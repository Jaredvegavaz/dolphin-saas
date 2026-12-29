"use client";

import { BellRing, RotateCcw } from "lucide-react";
import { getOrderWaiterAndChannel } from "@dolphin/domain";
import { Button, GlassPanel } from "@dolphin/ui";
import { describeElapsed } from "@/lib/elapsed";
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

/** Finished orders nobody has picked up; gone when there are none. */
export function KdsReadyDrawer({
  readyTickets,
  waitingTickets,
  nowMs,
  pendingOrderId,
  onMarkDelivered,
  onRecallOrder,
  onPingWaiter,
}: KdsReadyDrawerProps) {
  if (readyTickets.length + waitingTickets.length === 0) return null;

  return (
    <section aria-label="Listas para recoger" className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
        Listas para recoger{" "}
        <span className="font-normal tabular-nums text-[var(--ink-muted)]">
          {readyTickets.length}
        </span>
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {readyTickets.map(({ ticket }) => {
          const channel = getOrderWaiterAndChannel(toDomainKdsOrder(ticket));
          const isBusy = pendingOrderId === ticket.id;
          return (
            <GlassPanel key={ticket.id} asChild plane={2} radius="card">
              <li className="flex flex-col gap-3 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xl font-semibold break-words text-[var(--ink-primary)]">
                      {channel.displayTitle}
                    </p>
                    <p className="text-sm text-[var(--ink-muted)]">
                      {ticket.claimedByName
                        ? `Va por ella ${ticket.claimedByName}`
                        : (channel.waiterName ?? channel.channelLabel)}
                    </p>
                  </div>
                  <span className="shrink-0 text-lg font-semibold tabular-nums text-[var(--ink-primary)]">
                    {describeElapsed(ticket.readyAtIso ?? ticket.updatedAtIso, nowMs)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="glass"
                    loading={isBusy}
                    onClick={() => onMarkDelivered(ticket.id)}
                    className="flex-1"
                  >
                    Entregada
                  </Button>
                  <Button
                    type="button"
                    variant="glass"
                    size="icon"
                    loading={isBusy}
                    onClick={() => onPingWaiter(ticket.id)}
                    aria-label={`Llamar mesero, ${channel.displayTitle}`}
                    title="Llamar mesero"
                  >
                    <BellRing className="h-5 w-5" aria-hidden="true" />
                  </Button>
                  <RecallButton
                    title={channel.displayTitle}
                    loading={isBusy}
                    onClick={() => onRecallOrder(ticket.id)}
                  />
                </div>
              </li>
            </GlassPanel>
          );
        })}
        {waitingTickets.map(({ ticket, waitingFor }) => {
          const title = getOrderWaiterAndChannel(toDomainKdsOrder(ticket)).displayTitle;
          return (
            <li
              key={ticket.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] px-5 py-4"
            >
              <div className="min-w-0">
                <p className="text-xl font-semibold break-words text-[var(--ink-primary)]">
                  {title}
                </p>
                <p className="text-sm text-[var(--ink-muted)]">
                  Falta {waitingFor.join(", ") || "otra cocina"}
                </p>
              </div>
              <RecallButton
                title={title}
                loading={pendingOrderId === ticket.id}
                onClick={() => onRecallOrder(ticket.id)}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RecallButton({
  title,
  loading,
  onClick,
}: {
  title: string;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="glass"
      size="icon"
      loading={loading}
      onClick={onClick}
      aria-label={`Regresar a preparación, ${title}`}
      title="Regresar a preparación"
    >
      <RotateCcw className="h-5 w-5" aria-hidden="true" />
    </Button>
  );
}
