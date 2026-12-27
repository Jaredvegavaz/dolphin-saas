"use client";

import { Flame, Lock, Receipt, Trash2, WifiOff } from "lucide-react";
import { Badge, Button, EmptyState, GlassPanel } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import type { WaiterPermissionsDto } from "@/components/meseros/types";
import {
  formatMxn,
  type KdsItemStatusDto,
  type PosOrderDetailDto,
  type PosOrderLineDto,
} from "@/components/pos/types";
import type { WaiterOfflineRoundLineSummary } from "@/schemas/waiter";

const KDS_STATUS_LABELS: Record<
  KdsItemStatusDto,
  {
    label: string;
    variant: "neutral" | "occupied" | "available" | "warning" | "danger";
  }
> = {
  PENDING: { label: "Pendiente", variant: "neutral" },
  IN_PREP: { label: "En cocina", variant: "warning" },
  READY: { label: "Listo", variant: "available" },
  DELIVERED: { label: "Entregado", variant: "occupied" },
  CANCELLED: { label: "Cancelado", variant: "danger" },
};

export interface PendingOfflineLineView extends WaiterOfflineRoundLineSummary {
  roundUuid: string;
  createdAtIso: string;
}

export interface TableBillPanelProps {
  order: PosOrderDetailDto;
  visibleLines: PosOrderLineDto[];
  pendingOfflineLines: PendingOfflineLineView[];
  permissions: WaiterPermissionsDto;
  firingCourseId: string | null;
  requestingBill: boolean;
  onFireCourse: (courseId: string) => void;
  onVoidLineSelect: (line: PosOrderLineDto) => void;
  onRequestBill: () => void;
  onOpenVoidAccount: () => void;
}

export function TableBillPanel({
  order,
  visibleLines,
  pendingOfflineLines,
  permissions,
  firingCourseId,
  requestingBill,
  onFireCourse,
  onVoidLineSelect,
  onRequestBill,
  onOpenVoidAccount,
}: TableBillPanelProps) {
  return (
    <div className="flex flex-col gap-3">
      {pendingOfflineLines.length > 0 ? (
        <GlassPanel
          plane={2}
          radius="card"
          className="flex flex-col gap-2 border border-[var(--status-warning)] bg-[var(--status-warning-soft)] p-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
            <WifiOff className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
            <span>Pendiente de sincronizar ({pendingOfflineLines.length})</span>
          </div>
          {pendingOfflineLines.map((pl, idx) => (
            <div
              key={`${pl.roundUuid}-${idx}`}
              className="flex items-center justify-between text-xs text-[var(--ink-primary)]"
            >
              <span>
                {pl.qty}× {pl.name}
              </span>
              <span className="tabular-nums font-medium">{formatMxn(pl.subtotalCents)}</span>
            </div>
          ))}
        </GlassPanel>
      ) : null}

      {order.courses.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {order.courses.map((course) => {
            const hasItems = visibleLines.some((l) => l.orderCourseId === course.id);
            if (!hasItems) return null;
            return (
              <Button
                key={course.id}
                type="button"
                variant={course.fired ? "glass" : "brand"}
                size="sm"
                disabled={course.fired}
                loading={firingCourseId === course.id}
                onClick={() => onFireCourse(course.id)}
              >
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span>
                  {course.fired ? `${course.name} marchado` : `Marchar ${course.name}`}
                </span>
              </Button>
            );
          })}
        </div>
      ) : null}

      {visibleLines.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            title="Mesa sin platillos enviados"
            description="Cambia a 'Agregar ronda' para capturar el primer pedido."
          />
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-2">
          {visibleLines.map((line) => {
            const isSent = line.sentQty >= 0.0001;
            const statusInfo = KDS_STATUS_LABELS[line.kdsItemStatus];
            const canDeleteLine = !isSent || permissions.canVoidOrDiscount;

            return (
              <GlassPanel
                key={line.id}
                plane={2}
                radius="card"
                className="flex items-center justify-between gap-3 border border-[var(--border-subtle)] p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="tabular-nums text-sm font-semibold text-[var(--accent-secondary)]">
                      {line.qty}×
                    </span>
                    <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {line.productNameSnapshot}
                    </span>
                    <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                  </div>
                  {line.modifiers.length > 0 || line.kitchenNote ? (
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      {[line.modifiers.map((m) => m.name).join(", "), line.kitchenNote]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                  <span className="tabular-nums mt-1 inline-block text-xs font-medium text-[var(--ink-primary)]">
                    {formatMxn(line.subtotalInclCents)}
                  </span>
                </div>

                {canDeleteLine ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Cancelar ${line.productNameSnapshot}`}
                    onClick={() => onVoidLineSelect(line)}
                    className="text-[var(--status-danger)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <span
                    title="Solo caja o gerente puede cancelar platillos ya enviados"
                    className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-medium text-[var(--ink-muted)]"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Enviado</span>
                  </span>
                )}
              </GlassPanel>
            );
          })}
        </div>
      )}

      <GlassPanel
        plane={3}
        radius="card"
        className="flex flex-col gap-3 border border-[var(--border-subtle)] p-4"
      >
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--ink-secondary)]">Subtotal</span>
          <span className="tabular-nums font-medium">{formatMxn(order.subtotalExclCents)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--ink-secondary)]">Impuestos</span>
          <span className="tabular-nums font-medium">{formatMxn(order.taxCents)}</span>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-semibold">
          <span>Total de la mesa</span>
          <span className="tabular-nums">{formatMxn(order.totalCents)}</span>
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          disabled={order.totalCents <= 0}
          loading={requestingBill}
          onClick={onRequestBill}
          className="min-h-12 w-full"
        >
          <Receipt className="h-4 w-4" aria-hidden="true" />
          <span>
            {order.billRequested
              ? "Reimprimir pre-cuenta"
              : esMxMessages.waiter.actions.requestCheck}
          </span>
        </Button>

        {permissions.canVoidOrDiscount ? (
          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={onOpenVoidAccount}
            className="w-full text-[var(--status-danger)]"
          >
            Anular cuenta completa
          </Button>
        ) : null}
      </GlassPanel>
    </div>
  );
}
