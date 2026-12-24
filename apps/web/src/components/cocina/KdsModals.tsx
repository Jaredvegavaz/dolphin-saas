"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Flame,
  History,
  Lock,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { formatTime } from "@dolphin/i18n";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  PinPad,
  toast,
} from "@dolphin/ui";
import { clearOperatorAction, switchOperatorByPinAction } from "@/actions/operator";
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";
import type { KitchenOfTheDay } from "@/lib/kitchen-of-the-day";
import type { ActiveOperator } from "@/lib/operator-pin";
import type { KdsHistoryEventDto, KdsShiftSummaryDto } from "./types";

const EVENT_LABELS: Record<KdsHistoryEventDto["eventType"], string> = {
  STARTED_PREP: "Inició preparación",
  ITEM_PROGRESS: "Avance de platillo",
  ALLERGY_ACK: "Alergia confirmada",
  BUMPED_READY: "Marcado listo",
  RECALLED: "Recuperado a cocina",
  PING_WAITER: "Llamó a mesero",
  WAITER_CLAIMED: "Mesero en camino",
  DELIVERED: "Entregado",
};

export interface KdsShiftSummaryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: KdsShiftSummaryDto;
  locationName: string;
}

export function KdsShiftSummaryModal({
  open,
  onOpenChange,
  summary,
  locationName,
}: KdsShiftSummaryModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-theme="spatial-dark" className="max-w-md">
        <DialogHeader>
          <DialogTitle>Resumen de turno</DialogTitle>
          <DialogDescription>
            Resumen de cocina en {locationName}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--status-available)]" aria-hidden="true" />
              <span>Pedidos completados</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-semibold text-[var(--ink-primary)]">
              {summary.completedTickets}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-[var(--ink-secondary)]">
              {summary.deliveredTickets} entregadas
            </p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
              <Clock className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
              <span>Tiempo promedio</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-semibold text-[var(--ink-primary)]">
              {summary.averagePrepMinutes} min
            </p>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Desde inicio hasta listo
            </p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--status-available-soft)] p-4">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <TrendingUp className="h-4 w-4 text-[var(--status-available)]" aria-hidden="true" />
              <span>A tiempo</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-semibold text-[var(--ink-primary)]">
              {summary.onTimePercent}%
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-[var(--ink-secondary)]">
              {summary.onTimeCount} dentro de meta
            </p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--status-danger-soft)] p-4">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <Flame className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
              <span>Retrasados</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-semibold text-[var(--ink-primary)]">
              {summary.lateCount}
            </p>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Superaron meta objetivo
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface KdsHistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  events: KdsHistoryEventDto[];
  loading: boolean;
  timezone: string;
  onRecallOrder: (orderId: string) => void;
  onRefresh: () => void;
}

export function KdsHistoryModal({
  open,
  onOpenChange,
  events,
  loading,
  timezone,
  onRecallOrder,
  onRefresh,
}: KdsHistoryModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-theme="spatial-dark" className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <DialogTitle className="flex items-center gap-2">
                <History className="h-5 w-5 text-[var(--accent-secondary)]" aria-hidden="true" />
                <span>Historial últimas 24 h</span>
              </DialogTitle>
              <DialogDescription>
                Línea de tiempo de eventos de cocina y recuperación rápida
              </DialogDescription>
            </div>
            <Button type="button" variant="glass" size="sm" loading={loading} onClick={onRefresh}>
              Actualizar
            </Button>
          </div>
        </DialogHeader>

        <div className="mt-4 max-h-[60dvh] space-y-2 overflow-y-auto pr-1">
          {events.length === 0 ? (
            <p className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-6 text-center text-sm text-[var(--ink-muted)]">
              {loading ? "Cargando historial..." : "No hay eventos registrados en las últimas 24 horas."}
            </p>
          ) : (
            events.map((ev) => {
              const canRecall =
                ev.kdsStatus === "READY" || ev.kdsStatus === "DELIVERED";
              return (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                        #{ev.ticketCode || ev.dailyFolio}
                      </span>
                      <span className="text-sm font-medium text-[var(--ink-primary)]">
                        {ev.tableName ?? ev.customerName ?? ev.orderNumber}
                      </span>
                      <Badge
                        variant={
                          ev.eventType === "BUMPED_READY" || ev.eventType === "DELIVERED"
                            ? "available"
                            : ev.eventType === "ALLERGY_ACK"
                              ? "danger"
                              : ev.eventType === "RECALLED"
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {EVENT_LABELS[ev.eventType]}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {formatTime(ev.createdAtIso, { timeZone: timezone })}
                      {ev.actorName ? ` · ${ev.actorName}` : ""}
                      {ev.stationName ? ` · ${ev.stationName}` : ""}
                      {ev.payloadSummary ? ` · ${ev.payloadSummary}` : ""}
                    </p>
                  </div>

                  {canRecall ? (
                    <Button
                      type="button"
                      variant="glass"
                      size="sm"
                      onClick={() => onRecallOrder(ev.orderId)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Recuperar</span>
                    </Button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface KdsPinSwitchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locationId: string;
  locationName: string;
  activeOperator: ActiveOperator | null;
  /** Opens the kitchen this person has today. */
  onSwitched: (kitchen: KitchenOfTheDay) => void;
}

export function KdsPinSwitchDialog({
  open,
  onOpenChange,
  locationId,
  locationName,
  activeOperator,
  onSwitched,
}: KdsPinSwitchDialogProps) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  async function handleComplete(submittedPin: string) {
    setError(undefined);
    setLoading(true);
    try {
      const result = await switchOperatorByPinAction({
        pin: submittedPin,
        locationId,
      });

      if (!result.ok) {
        setError(result.error);
        setPin("");
        return;
      }

      toast.success(
        `Operador activo: ${result.operator.fullName} (${POS_ROLE_LABELS[result.operator.posRole]})`,
      );
      setPin("");
      onOpenChange(false);
      onSwitched(result.kitchen);
      router.refresh();
    } catch {
      setError("No pudimos validar el PIN. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLockOperator() {
    setLoading(true);
    try {
      await clearOperatorAction();
      toast.info("Operador bloqueado en esta pantalla");
      setPin("");
      onOpenChange(false);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setPin("");
          setError(undefined);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent data-theme="spatial-dark" className="max-w-sm">
        <DialogHeader className="text-center">
          <DialogTitle>Cambio de operador en cocina</DialogTitle>
          <DialogDescription>
            {locationName}
            {activeOperator ? ` · Actual: ${activeOperator.fullName}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col items-center gap-4">
          <PinPad
            value={pin}
            onValueChange={(next) => {
              setPin(next);
              if (error) setError(undefined);
            }}
            onComplete={handleComplete}
            loading={loading}
            error={error}
            submitLabel={esMxMessages.pinPad.submit}
            clearLabel={esMxMessages.pinPad.clear}
            backspaceLabel={esMxMessages.pinPad.backspace}
            className="border-0 bg-transparent p-2 shadow-none"
          />

          {activeOperator ? (
            <Button
              type="button"
              variant="glass"
              size="sm"
              disabled={loading}
              onClick={handleLockOperator}
              className="w-full"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Bloquear operador actual</span>
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
