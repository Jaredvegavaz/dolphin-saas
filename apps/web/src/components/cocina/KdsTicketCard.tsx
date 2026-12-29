"use client";

import { BellRing, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  computeOrderCompletionProgress,
  computeOrderTimerState,
  getOrderWaiterAndChannel,
} from "@dolphin/domain";
import { Button, GlassPanel, cn } from "@dolphin/ui";
import { describeMinutes } from "@/lib/elapsed";
import { getTicketAllergyState, toDomainKdsOrder } from "./kds-domain-adapter";
import { KdsTicketLineRow } from "./KdsTicketLineRow";
import { getTicketTasks, type DishHolder } from "./kds-cook";
import type { KdsStationTicket } from "./kds-station-view";
import type { KdsTicketLineDto } from "./types";

/** The header alone says how late an order is, from across the kitchen. */
const HEADER_CLASS = {
  red: "bg-[var(--status-danger-solid)] text-[var(--status-solid-foreground)]",
  yellow: "bg-[var(--status-warning-solid)] text-[var(--status-solid-foreground)]",
  green: "bg-[var(--surface-subtle)] text-[var(--ink-primary)]",
} as const;

export type TakeIntent = "TAKE" | "TAKE_OVER" | "RELEASE";

export interface KdsTicketCardProps {
  view: KdsStationTicket;
  /** Other kitchens that have not finished their part. */
  waitingFor: readonly string[];
  /** Labels each dish with its kitchen. */
  getStationLabel: (line: KdsTicketLineDto) => string | null;
  nowMs: number;
  isTopPriority: boolean;
  pendingActionKey: string | null;
  /** Who has each dish; null where nobody takes dishes. */
  holderOf: (line: KdsTicketLineDto) => DishHolder | null;
  onTakeDishes: (orderId: string, lineIds: string[], intent: TakeIntent) => void;
  onAssignDish?: (line: KdsTicketLineDto) => void;
  onStartPrep: (orderId: string) => void;
  onUpdateItemProgress: (
    orderId: string,
    orderLineId: string,
    nextCompletedQty: number,
  ) => void;
  onAckAllergy: (orderId: string) => void;
  onBumpReady: (orderId: string, lineIds: string[]) => void;
  onPingWaiter: (orderId: string) => void;
  onRecallOrder: (orderId: string) => void;
}

export function KdsTicketCard({
  view,
  waitingFor,
  getStationLabel,
  nowMs,
  isTopPriority,
  pendingActionKey,
  holderOf,
  onTakeDishes,
  onAssignDish,
  onStartPrep,
  onUpdateItemProgress,
  onAckAllergy,
  onBumpReady,
  onPingWaiter,
  onRecallOrder,
}: KdsTicketCardProps) {
  const { ticket, lines, askedLines } = view;
  const tasks = getTicketTasks(askedLines, view.targetLineIds, holderOf);
  const canTake = tasks.takeLineIds.length > 0;
  // Repeating the same kitchen or course under every dish says nothing.
  const mixesStations = new Set(lines.map((line) => line.stationId)).size > 1;
  const mixesCourses = new Set(lines.map((line) => line.courseName)).size > 1;
  const domainOrder = toDomainKdsOrder({ ...ticket, lines: askedLines });
  const timer = computeOrderTimerState(domainOrder, nowMs);
  const progress = computeOrderCompletionProgress(domainOrder);
  const channel = getOrderWaiterAndChannel(domainOrder);
  const allergy = getTicketAllergyState(ticket);

  const details = [
    ticket.tableName ? ticket.waiterName : channel.channelLabel,
    ticket.guestCount === 1 ? "1 persona" : `${ticket.guestCount} personas`,
  ].filter(Boolean);
  const isOrderBusy = pendingActionKey === ticket.id;

  return (
    <GlassPanel
      plane={2}
      radius="card"
      data-testid={`kds-ticket-${ticket.id}`}
      className="flex flex-col overflow-hidden"
    >
      <header
        className={cn(
          "flex items-center justify-between gap-3 px-5 py-3",
          HEADER_CLASS[timer.level === "red" || timer.level === "yellow" ? timer.level : "green"],
        )}
      >
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold leading-tight tracking-[-0.02em] break-words">
            {channel.displayTitle}
          </h2>
          <p className="text-base opacity-85">
            {[isTopPriority ? "Primero" : null, ...details].filter(Boolean).join(", ")}
          </p>
        </div>
        <p className="shrink-0 text-2xl font-semibold tracking-[-0.02em] tabular-nums">
          {describeMinutes(timer.elapsedSeconds / 60)}
          <span className="sr-only">
            {timer.level === "red" ? ", retrasada" : ""}, meta {timer.targetMinutes} min
          </span>
        </p>
      </header>

      <div className="flex flex-1 flex-col gap-3 px-5 pt-3 pb-5">
        {allergy.hasAllergy ? (
          <div
            role="alert"
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2.5",
              allergy.blocked
                ? "bg-[var(--status-danger-soft)]"
                : "bg-[var(--status-available-soft)]",
            )}
          >
            <div className="flex min-w-0 flex-1 basis-36 items-start gap-2">
              {allergy.blocked ? (
                <ShieldAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-danger)]"
                  aria-hidden="true"
                />
              ) : (
                <ShieldCheck
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-available)]"
                  aria-hidden="true"
                />
              )}
              <div className="flex min-w-0 flex-col">
                {allergy.alerts.map((alertText, idx) => (
                  <span
                    key={idx}
                    className="block break-words text-base font-semibold lowercase first-letter:uppercase text-[var(--ink-primary)]"
                  >
                    {alertText}
                  </span>
                ))}
                {allergy.blocked ? null : (
                  <span className="text-sm text-[var(--ink-secondary)]">
                    Confirmada{ticket.allergyAckByName ? ` por ${ticket.allergyAckByName}` : ""}
                  </span>
                )}
              </div>
            </div>

            {allergy.blocked ? (
              <Button
                type="button"
                variant="danger"
                loading={isOrderBusy}
                onClick={() => onAckAllergy(ticket.id)}
                aria-label="Confirmar alergia"
              >
                Confirmar
              </Button>
            ) : null}
          </div>
        ) : null}

        <ul
          className="flex flex-1 flex-col gap-1.5"
          aria-label="Platillos del pedido"
        >
          {lines.map((line) => (
            <KdsTicketLineRow
              key={line.id}
              line={line}
              stationLabel={mixesStations || line.stationId === null ? getStationLabel(line) : null}
              showsCourse={mixesCourses}
              isHeld={!askedLines.includes(line)}
              highlightAllergens={allergy.hasAllergy}
              disabled={isOrderBusy}
              holder={holderOf(line)}
              onTake={(lineId, intent) => onTakeDishes(ticket.id, [lineId], intent)}
              onAssign={onAssignDish ? () => onAssignDish(line) : undefined}
              onAdvance={(lineId, nextQty) =>
                onUpdateItemProgress(ticket.id, lineId, nextQty)
              }
            />
          ))}
        </ul>

        {ticket.kitchenNote && !allergy.hasAllergy ? (
          <p className="text-base font-medium text-[var(--status-warning)]">
            {ticket.kitchenNote}
          </p>
        ) : null}

        {progress.completedUnits > 0 || waitingFor.length > 0 ? (
          <p className="text-sm tabular-nums text-[var(--ink-muted)]">
            {[
              `${progress.completedUnits} de ${progress.totalUnits} listos`,
              waitingFor.length > 0 ? `falta ${waitingFor.join(", ")}` : null,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {canTake ? (
            <Button
              type="button"
              variant="glass"
              size="lg"
              loading={isOrderBusy}
              onClick={() => onTakeDishes(ticket.id, tasks.takeLineIds, "TAKE")}
              className="flex-1"
            >
              {tasks.takeLineIds.length > 1 ? "Yo hago todo" : "Yo lo hago"}
            </Button>
          ) : null}

          {ticket.kdsStatus === "PENDING" && !canTake && !tasks.isOthersWork ? (
            <Button
              type="button"
              variant="glass"
              size="lg"
              loading={isOrderBusy}
              onClick={() => onStartPrep(ticket.id)}
              className="flex-1"
            >
              Empezar
            </Button>
          ) : tasks.finishLineIds.length > 0 && ticket.kdsStatus !== "PENDING" ? (
            <Button
              type="button"
              variant="glass"
              size="lg"
              disabled={allergy.blocked}
              loading={isOrderBusy}
              title={allergy.blocked ? "Confirma la alergia antes de marcar lista" : undefined}
              onClick={() => onBumpReady(ticket.id, tasks.finishLineIds)}
              className="flex-1"
            >
              {allergy.blocked ? "Confirma la alergia" : "Lista"}
            </Button>
          ) : null}

          <Button
            type="button"
            variant="glass"
            size="icon"
            className="h-13 w-13"
            loading={isOrderBusy}
            onClick={() => onPingWaiter(ticket.id)}
            aria-label={`Llamar mesero, ${channel.displayTitle}`}
            title="Llamar mesero"
          >
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </Button>

          {ticket.kdsStatus === "IN_PREP" && progress.hasStartedAnyUnit ? (
            <Button
              type="button"
              variant="glass"
              size="icon"
              className="h-13 w-13"
              loading={isOrderBusy}
              onClick={() => onRecallOrder(ticket.id)}
              aria-label={`Empezar de nuevo, ${channel.displayTitle}`}
              title="Empezar de nuevo"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>
    </GlassPanel>
  );
}
