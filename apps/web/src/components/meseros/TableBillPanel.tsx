"use client";

import { Flame, Lock, Receipt, Trash2, WifiOff } from "lucide-react";
import { Button, EmptyState, GlassPanel, cn } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import type { WaiterPermissionsDto } from "@/components/meseros/types";
import {
  formatMxn,
  type KdsItemStatusDto,
  type PosOrderDetailDto,
  type PosOrderLineDto,
} from "@/components/pos/types";
import type { WaiterOfflineRoundLineSummary } from "@/schemas/waiter";

const LINE_STATUS: Record<KdsItemStatusDto, { label: string; className: string }> = {
  PENDING: { label: "En cocina, sin empezar", className: "text-[var(--ink-muted)]" },
  IN_PREP: { label: "En cocina", className: "text-[var(--ink-muted)]" },
  READY: { label: "Listo para recoger", className: "font-medium text-[var(--accent-primary)]" },
  DELIVERED: { label: "Entregado", className: "text-[var(--ink-muted)]" },
  CANCELLED: { label: "Cancelado", className: "text-[var(--status-danger)]" },
};
const NOT_SENT = { label: "Sin enviar", className: "font-medium text-[var(--status-warning)]" };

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
  const usedCourses = order.courses.filter((course) =>
    visibleLines.some((line) => line.orderCourseId === course.id),
  );
  // With a single course there is nothing to hold back.
  const heldCourses = usedCourses.filter(
    (course) => usedCourses.length > 1 && !course.fired,
  );

  return (
    <div className="flex flex-col gap-3">
      {pendingOfflineLines.length > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-[var(--radius-card)] bg-[var(--status-warning-soft)] px-4 py-3 text-sm text-[var(--ink-primary)]">
          <p className="flex items-center gap-2 font-medium text-[var(--status-warning)]">
            <WifiOff className="h-5 w-5" aria-hidden="true" />
            Se envía a cocina cuando vuelva la red
          </p>
          {pendingOfflineLines.map((line, index) => (
            <p key={`${line.roundUuid}-${index}`} className="flex justify-between gap-3">
              <span>
                {line.qty} {line.name}
              </span>
              <span className="tabular-nums">{formatMxn(line.subtotalCents)}</span>
            </p>
          ))}
        </div>
      ) : null}

      {heldCourses.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {heldCourses.map((course) => (
            <Button
              key={course.id}
              type="button"
              variant="glass"
              className="flex-1"
              loading={firingCourseId === course.id}
              onClick={() => onFireCourse(course.id)}
            >
              <Flame className="h-5 w-5" aria-hidden="true" />
              Marchar {course.name}
            </Button>
          ))}
        </div>
      ) : null}

      {visibleLines.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            title="Todavía no piden nada"
            description="Regresa al menú para tomar el primer pedido."
          />
        </GlassPanel>
      ) : (
        <GlassPanel asChild plane={2} radius="card" className="overflow-hidden">
          <ul className="divide-y divide-[var(--border-subtle)]">
            {visibleLines.map((line) => (
              <BillLine
                key={line.id}
                line={line}
                canVoidSent={permissions.canVoidOrDiscount}
                onVoid={() => onVoidLineSelect(line)}
              />
            ))}
          </ul>
        </GlassPanel>
      )}

      <GlassPanel plane={2} radius="card" className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--ink-secondary)]">Subtotal</span>
          <span className="tabular-nums font-medium">{formatMxn(order.subtotalExclCents)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--ink-secondary)]">Impuestos</span>
          <span className="tabular-nums font-medium">{formatMxn(order.taxCents)}</span>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-base font-semibold">
          <span>Total</span>
          <span className="text-2xl tracking-[-0.02em] tabular-nums">{formatMxn(order.totalCents)}</span>
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          disabled={order.totalCents <= 0}
          loading={requestingBill}
          onClick={onRequestBill}
          className="w-full"
        >
          <Receipt className="h-5 w-5" aria-hidden="true" />
          <span>
            {order.billRequested
              ? "Reimprimir pre-cuenta"
              : esMxMessages.waiter.actions.requestCheck}
          </span>
        </Button>

        {permissions.canVoidOrDiscount ? (
          <Button
            type="button"
            variant="ghost"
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

function BillLine({
  line,
  canVoidSent,
  onVoid,
}: {
  line: PosOrderLineDto;
  canVoidSent: boolean;
  onVoid: () => void;
}) {
  const isSent = line.sentQty >= 0.0001;
  const status = isSent ? LINE_STATUS[line.kdsItemStatus] : NOT_SENT;
  const extras = [...line.modifiers.map((modifier) => modifier.name), line.kitchenNote]
    .filter(Boolean)
    .join(", ");
  return (
    <li className="flex min-h-18 items-center gap-3 px-4 py-2.5">
      <span className="min-w-6 self-start text-base font-semibold tabular-nums">{line.qty}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-medium leading-snug text-[var(--ink-primary)]">
          {line.productNameSnapshot}
        </span>
        {extras ? <span className="text-sm text-[var(--ink-muted)]">{extras}</span> : null}
        <span className={cn("text-sm", status.className)}>{status.label}</span>
      </span>
      <span className="text-base font-medium tabular-nums">{formatMxn(line.subtotalInclCents)}</span>
      {!isSent || canVoidSent ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Cancelar ${line.productNameSnapshot}`}
          onClick={onVoid}
          className="-mr-2"
        >
          <Trash2 className="h-5 w-5" aria-hidden="true" />
        </Button>
      ) : (
        <Lock
          className="h-4 w-4 text-[var(--ink-muted)]"
          aria-label="Solo caja o gerente puede cancelarlo"
        />
      )}
    </li>
  );
}
