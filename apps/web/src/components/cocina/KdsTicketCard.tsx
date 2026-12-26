"use client";

import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Flame,
  Hand,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  computeOrderCompletionProgress,
  computeOrderTimerState,
  getOrderWaiterAndChannel,
} from "@dolphin/domain";
import { Badge, Button, GlassPanel, cn } from "@dolphin/ui";
import { formatKdsDurationMMSS } from "@/schemas/kds";
import { getTicketAllergyState, toDomainKdsOrder } from "./kds-domain-adapter";
import { KdsTicketLineRow } from "./KdsTicketLineRow";
import { getTicketTasks, type DishHolder } from "./kds-cook";
import type { KdsStationTicket } from "./kds-station-view";
import type { KdsTicketLineDto } from "./types";

export type TakeIntent = "TAKE" | "TAKE_OVER" | "RELEASE";

export interface KdsTicketCardProps {
  view: KdsStationTicket;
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
  const { ticket, lines, waitingFor } = view;
  const tasks = getTicketTasks(lines, view.targetLineIds, holderOf);
  const canTake = tasks.takeLineIds.length > 0;
  const domainOrder = toDomainKdsOrder({ ...ticket, lines });
  const timer = computeOrderTimerState(domainOrder, nowMs);
  const progress = computeOrderCompletionProgress(domainOrder);
  const channel = getOrderWaiterAndChannel(domainOrder);
  const allergy = getTicketAllergyState(ticket);

  const trafficAccentClass =
    timer.level === "red"
      ? "bg-[var(--status-danger)]"
      : timer.level === "yellow"
        ? "bg-[var(--status-warning)]"
        : "bg-[var(--status-available)]";

  const isLate = timer.level === "red";
  const details = [
    channel.channelLabel,
    ticket.tableName ? `#${ticket.dailyFolio}` : null,
    ticket.waiterName,
    ticket.guestCount === 1 ? "1 persona" : `${ticket.guestCount} personas`,
  ].filter(Boolean);

  const progressRatio = Math.min(100, Math.round(timer.maxRatio * 100));
  const isOrderBusy = pendingActionKey === ticket.id;

  return (
    <GlassPanel
      plane={2}
      radius="card"
      data-testid={`kds-ticket-${ticket.id}`}
      className={cn(
        "flex flex-col overflow-hidden border",
        isTopPriority
          ? "border-[var(--accent-primary)]"
          : allergy.blocked
            ? "border-[var(--status-danger)]"
            : "border-[var(--border-subtle)]",
      )}
    >
      <div className="h-1.5 w-full bg-[var(--surface-subtle)]">
        <div
          className={cn(
            "h-full origin-left transition-[transform] duration-300 ease-[var(--ease-out)]",
            trafficAccentClass,
          )}
          style={{
            transform: `scaleX(${Math.max(0.06, progressRatio / 100)})`,
          }}
        />
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            {isTopPriority ? (
              <Badge variant="danger" className="self-start">
                Primero
              </Badge>
            ) : null}
            <h2 className="break-words text-2xl font-semibold leading-tight tracking-[-0.02em] text-[var(--ink-primary)]">
              {channel.displayTitle}
            </h2>
            <p className="tabular-nums text-sm text-[var(--ink-secondary)]">{details.join(" · ")}</p>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <div
              className={cn(
                "tabular-nums rounded-[var(--radius-control)] border px-2.5 py-1 text-xl font-semibold",
                timer.level === "red"
                  ? "border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--ink-primary)]"
                  : timer.level === "yellow"
                    ? "border-[var(--status-warning)] bg-[var(--status-warning-soft)] text-[var(--ink-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--ink-primary)]",
              )}
            >
              {formatKdsDurationMMSS(timer.elapsedSeconds)}
            </div>
            <span className="tabular-nums text-xs text-[var(--ink-muted)]">
              {isLate ? "Retrasado · " : ""}
              Meta {timer.targetMinutes} min
            </span>
          </div>
        </div>

        {allergy.hasAllergy ? (
          <div
            role="alert"
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2",
              allergy.blocked
                ? "border-[var(--status-danger)] bg-[var(--status-danger-soft)]"
                : "border-[var(--status-available)] bg-[var(--status-available-soft)]",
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
                    className="break-words text-sm font-semibold text-[var(--ink-primary)]"
                  >
                    {alertText}
                  </span>
                ))}
                {allergy.blocked ? null : (
                  <span className="text-xs text-[var(--ink-secondary)]">
                    Confirmada{ticket.allergyAckByName ? ` por ${ticket.allergyAckByName}` : ""}
                  </span>
                )}
              </div>
            </div>

            {allergy.blocked ? (
              <Button
                type="button"
                variant="danger"
                size="sm"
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
          className="flex flex-1 flex-col gap-2"
          aria-label="Platillos del pedido"
        >
          {lines.map((line) => (
            <KdsTicketLineRow
              key={line.id}
              line={line}
              stationLabel={getStationLabel(line)}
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
          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]">
            Nota: {ticket.kitchenNote}
          </div>
        ) : null}

        <div className="flex items-start justify-between gap-3 text-sm text-[var(--ink-muted)]">
          <span className="shrink-0 tabular-nums">
            {progress.completedUnits} de {progress.totalUnits} listos
          </span>
          {waitingFor.length > 0 ? (
            <span className="text-right font-medium text-[var(--ink-secondary)]">
              Falta: {waitingFor.join(", ")}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {canTake ? (
            <Button
              type="button"
              variant="brand"
              size="md"
              loading={isOrderBusy}
              onClick={() => onTakeDishes(ticket.id, tasks.takeLineIds, "TAKE")}
              className="flex-1"
            >
              <Hand className="h-4 w-4" aria-hidden="true" />
              <span>{tasks.takeLineIds.length > 1 ? "Yo hago todo" : "Yo lo hago"}</span>
            </Button>
          ) : null}

          {ticket.kdsStatus === "PENDING" && !canTake && !tasks.isOthersWork ? (
            <Button
              type="button"
              variant="brand"
              size="md"
              loading={isOrderBusy}
              onClick={() => onStartPrep(ticket.id)}
              className="flex-1"
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
              <span>Iniciar preparación</span>
            </Button>
          ) : tasks.finishLineIds.length > 0 && ticket.kdsStatus !== "PENDING" ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={allergy.blocked}
              loading={isOrderBusy}
              title={
                allergy.blocked
                  ? "Confirma la alergia antes de marcar listo"
                  : "Marcar pedido como listo para recoger"
              }
              onClick={() => onBumpReady(ticket.id, tasks.finishLineIds)}
              className="flex-1"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {allergy.blocked ? "Confirma la alergia" : "Marcar listo"}
              </span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="glass"
            size="md"
            loading={isOrderBusy}
            onClick={() => onPingWaiter(ticket.id)}
            aria-label="Llamar mesero"
            title="Llamar mesero para este pedido"
          >
            <BellRing className="h-4 w-4" aria-hidden="true" />
            <span>Llamar mesero</span>
          </Button>

          {ticket.kdsStatus === "IN_PREP" && progress.hasStartedAnyUnit ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              loading={isOrderBusy}
              onClick={() => onRecallOrder(ticket.id)}
              aria-label="Recuperar"
              title="Reiniciar avance del pedido"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}

          {ticket.kdsStatus === "PENDING" ? (
            <span className="sr-only" aria-label="Pedido en espera de inicio">
              <ChefHat className="h-4 w-4" aria-hidden="true" />
            </span>
          ) : null}
        </div>
      </div>
    </GlassPanel>
  );
}
