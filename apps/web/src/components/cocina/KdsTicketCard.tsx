"use client";

import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Flame,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  computeOrderCompletionProgress,
  computeOrderTimerState,
  getOrderWaiterAndChannel,
  type KdsPriorityAlert,
} from "@dolphin/domain";
import { Badge, Button, GlassPanel, cn } from "@dolphin/ui";
import { formatKdsDurationMMSS } from "@/schemas/kds";
import { getTicketAllergyState, toDomainKdsOrder } from "./kds-domain-adapter";
import { KdsTicketLineRow } from "./KdsTicketLineRow";
import type { KdsTicketDto } from "./types";

export interface KdsTicketCardProps {
  ticket: KdsTicketDto;
  nowMs: number;
  isTopPriority: boolean;
  priorityAlert?: KdsPriorityAlert;
  pendingActionKey: string | null;
  onStartPrep: (orderId: string) => void;
  onUpdateItemProgress: (
    orderId: string,
    orderLineId: string,
    nextCompletedQty: number,
  ) => void;
  onAckAllergy: (orderId: string) => void;
  onBumpReady: (orderId: string) => void;
  onPingWaiter: (orderId: string) => void;
  onRecallOrder: (orderId: string) => void;
}

export function KdsTicketCard({
  ticket,
  nowMs,
  isTopPriority,
  priorityAlert,
  pendingActionKey,
  onStartPrep,
  onUpdateItemProgress,
  onAckAllergy,
  onBumpReady,
  onPingWaiter,
  onRecallOrder,
}: KdsTicketCardProps) {
  const domainOrder = toDomainKdsOrder(ticket);
  const timer = computeOrderTimerState(domainOrder, nowMs);
  const progress = computeOrderCompletionProgress(domainOrder);
  const channel = getOrderWaiterAndChannel(domainOrder);
  const allergy = getTicketAllergyState(ticket);

  const visibleLines = ticket.lines.filter(
    (line) =>
      !line.comboParentLineId &&
      line.qty > 0 &&
      line.kdsItemStatus !== "CANCELLED",
  );

  const trafficAccentClass =
    timer.level === "red"
      ? "bg-[var(--status-danger)]"
      : timer.level === "yellow"
        ? "bg-[var(--status-warning)]"
        : "bg-[var(--status-available)]";

  const priorityBadge: {
    label: "Urgente" | "Retrasado" | "En tiempo";
    variant: "danger" | "warning" | "available";
  } = isTopPriority
    ? { label: "Urgente", variant: "danger" }
    : timer.level === "red"
      ? { label: "Retrasado", variant: "danger" }
      : {
          label: "En tiempo",
          variant: timer.level === "yellow" ? "warning" : "available",
        };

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
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={priorityBadge.variant} dot>
                {priorityBadge.label}
              </Badge>
              <Badge
                variant={ticket.kdsStatus === "IN_PREP" ? "occupied" : "neutral"}
              >
                {ticket.kdsStatus === "IN_PREP"
                  ? "En preparación"
                  : "Por iniciar"}
              </Badge>
              <Badge variant="neutral">{channel.channelLabel}</Badge>
            </div>
            <h2 className="truncate text-lg font-semibold leading-tight text-[var(--ink-primary)]">
              {channel.displayTitle}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <span className="tabular-nums font-medium">
                #{ticket.ticketCode || ticket.dailyFolio}
              </span>
              {channel.waiterName ? (
                <span>· Mesero: {channel.waiterName}</span>
              ) : null}
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {ticket.guestCount}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <div
              className={cn(
                "tabular-nums rounded-[var(--radius-control)] border px-2.5 py-1 text-base font-semibold",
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
              Meta {timer.targetMinutes} min
              {timer.isOverTarget
                ? ` (+${formatKdsDurationMMSS(timer.excessSeconds)})`
                : ""}
            </span>
          </div>
        </div>

        {priorityAlert ? (
          <p className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)]">
            {priorityAlert.reasonLabel}
          </p>
        ) : null}

        {allergy.hasAllergy ? (
          <div
            role="alert"
            className={cn(
              "flex flex-col gap-2 rounded-[var(--radius-control)] border p-3",
              allergy.blocked
                ? "border-[var(--status-danger)] bg-[var(--status-danger-soft)]"
                : "border-[var(--status-available)] bg-[var(--status-available-soft)]",
            )}
          >
            <div className="flex items-start gap-2">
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
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {allergy.blocked
                    ? "Alerta médica de alergia — requiere confirmación"
                    : `Alergia confirmada${ticket.allergyAckByName ? ` por ${ticket.allergyAckByName}` : ""}`}
                </span>
                {allergy.alerts.map((alertText, idx) => (
                  <span
                    key={idx}
                    className="text-xs font-medium text-[var(--ink-primary)]"
                  >
                    {alertText}
                  </span>
                ))}
              </div>
            </div>

            {allergy.blocked ? (
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={isOrderBusy}
                onClick={() => onAckAllergy(ticket.id)}
                className="w-full"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Confirmar alergia</span>
              </Button>
            ) : null}
          </div>
        ) : null}

        {ticket.kitchenNote && !allergy.hasAllergy ? (
          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-warning-soft)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]">
            Nota: {ticket.kitchenNote}
          </div>
        ) : null}

        <ul
          className="flex flex-1 flex-col gap-2"
          aria-label="Platillos de la comanda"
        >
          {visibleLines.map((line) => (
            <KdsTicketLineRow
              key={line.id}
              line={line}
              disabled={isOrderBusy}
              onAdvance={(lineId, nextQty) =>
                onUpdateItemProgress(ticket.id, lineId, nextQty)
              }
            />
          ))}
        </ul>

        <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
          <span className="tabular-nums">
            Avance: {progress.completedUnits}/{progress.totalUnits} unidades
          </span>
          {ticket.stationNames.length > 0 ? (
            <span className="truncate">{ticket.stationNames.join(" · ")}</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {ticket.kdsStatus === "PENDING" ? (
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
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={allergy.blocked}
              loading={isOrderBusy}
              title={
                allergy.blocked
                  ? "Confirma la alerta médica de alergia antes de marcar listo"
                  : "Marcar comanda como lista para recoger"
              }
              onClick={() => onBumpReady(ticket.id)}
              className="flex-1"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {allergy.blocked ? "Bloqueado por alergia" : "Marcar listo"}
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant="glass"
            size="md"
            loading={isOrderBusy}
            onClick={() => onPingWaiter(ticket.id)}
            aria-label="Llamar mesero"
            title="Llamar mesero para esta comanda"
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
              title="Reiniciar avance de comanda"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}

          {ticket.kdsStatus === "PENDING" ? (
            <span className="sr-only" aria-label="Comanda en espera de inicio">
              <ChefHat className="h-4 w-4" aria-hidden="true" />
            </span>
          ) : null}
        </div>
      </div>
    </GlassPanel>
  );
}
