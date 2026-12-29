"use client";

import Link from "next/link";
import { ExternalLink, Printer, TriangleAlert } from "lucide-react";
import {
  Badge,
  Button,
  GlassPanel,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatusPill,
} from "@dolphin/ui";
import { OrderTimeline } from "./OrderTimeline";
import { PaymentsPanel } from "./PaymentsPanel";
import { RefundPanel } from "./RefundPanel";
import { getOrderTitleWithFolio } from "./order-title";
import {
  formatMxn,
  type OrderDetailDrawerDto,
  type PosPaymentMethodDto,
  type PosPermissionsDto,
} from "./types";
import { TicketPaper } from "@/components/screen/TicketPaper";

const PRINT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Sin imprimir",
  CLAIMED: "Imprimiendo",
  PRINTED: "Impreso",
  FAILED: "No se imprimió",
};

export function OrderDetailDrawer({
  detail,
  paymentMethods,
  permissions,
  timezone,
  onClose,
  onRefundCreated,
}: {
  detail: OrderDetailDrawerDto | null;
  paymentMethods: PosPaymentMethodDto[];
  permissions: PosPermissionsDto;
  timezone: string;
  onClose: () => void;
  onRefundCreated: () => void;
}) {
  const order = detail?.order ?? null;
  const canRefund =
    Boolean(order) &&
    permissions.canSettlePayments &&
    !order?.isRefund &&
    (order?.state === "PAID" || order?.state === "POSTED") &&
    (detail?.refundableLines.length ?? 0) > 0;

  return (
    <Sheet
      open={detail !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="max-w-lg gap-4">
        {order && detail ? (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>{getOrderTitleWithFolio(order)}</SheetTitle>
                <StatusPill
                  variant={
                    order.isRefund
                      ? "danger"
                      : order.state === "PAID" || order.state === "POSTED"
                        ? "available"
                        : order.state === "CANCELLED"
                          ? "neutral"
                          : "occupied"
                  }
                >
                  {order.isRefund
                    ? "Devolución"
                    : order.state === "PAID" || order.state === "POSTED"
                      ? "Cobrada"
                      : order.state === "CANCELLED"
                        ? "Cancelada"
                        : "Abierta"}
                </StatusPill>
              </div>
              <SheetDescription>
                {order.orderNumber} · Código de ticket: {order.ticketCode}
              </SheetDescription>
            </SheetHeader>

            {order.hasAllergy ? (
              <div className="flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]">
                <TriangleAlert className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
                <span>{order.kitchenNote || "Pedido marcado con alerta de alergia"}</span>
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Platillos
              </h3>
              <GlassPanel plane={1} radius="card" className="flex flex-col divide-y divide-[var(--border-subtle)] p-3">
                {order.lines
                  .filter((l) => l.qty !== 0)
                  .map((line) => (
                    <div
                      key={line.id}
                      className={cnFallback(line.comboParentLineId !== null)}
                    >
                      <div className="flex items-start justify-between gap-2 text-sm">
                        <span className="font-medium text-[var(--ink-primary)]">
                          <span className="tabular-nums">{line.qty}x</span> {line.productNameSnapshot}
                        </span>
                        <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                          {formatMxn(line.subtotalInclCents)}
                        </span>
                      </div>
                      {line.modifiers.length > 0 ? (
                        <p className="text-xs text-[var(--ink-secondary)]">
                          {line.modifiers.map((m) => m.name).join(", ")}
                        </p>
                      ) : null}
                      {line.kitchenNote ? (
                        <p className="text-xs text-[var(--status-warning)]">
                          Nota: {line.kitchenNote}
                        </p>
                      ) : null}
                    </div>
                  ))}
              </GlassPanel>
            </div>

            <GlassPanel plane={1} radius="card" className="flex flex-col gap-1.5 p-3 text-sm">
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMxn(order.subtotalExclCents)}</span>
              </div>
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Impuestos</span>
                <span className="tabular-nums">{formatMxn(order.taxCents)}</span>
              </div>
              {order.tipCents !== 0 ? (
                <div className="flex justify-between text-[var(--ink-secondary)]">
                  <span>Propina</span>
                  <span className="tabular-nums">{formatMxn(order.tipCents)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1.5 font-semibold text-[var(--ink-primary)]">
                <span>Total</span>
                <span className="tabular-nums">{formatMxn(order.totalCents)}</span>
              </div>
            </GlassPanel>

            <PaymentsPanel
              key={order.id}
              payments={order.payments}
              paymentMethods={paymentMethods}
              canChange={permissions.canSettlePayments && order.state === "PAID" && !order.isRefund}
              canChangeAlone={permissions.allowance.canVoidAlone}
              onChanged={() => {
                onClose();
                onRefundCreated();
              }}
            />

            <OrderTimeline steps={detail.timeline} timezone={timezone} />

            {order.state === "DRAFT" ? (
              <Button asChild variant="primary">
                <Link
                  href={
                    order.tableId && !order.splitParentOrderId
                      ? `/pos?tableId=${order.tableId}`
                      : `/pos?orderId=${order.id}`
                  }
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Abrir en Vender
                </Link>
              </Button>
            ) : null}

            {canRefund ? (
              <RefundPanel
                key={order.id}
                orderId={order.id}
                refundableLines={detail.refundableLines}
                paymentMethods={paymentMethods}
                canRefundAlone={permissions.allowance.canVoidAlone}
                onRefunded={() => {
                  onClose();
                  onRefundCreated();
                }}
              />
            ) : null}

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)]">
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Ticket</span>
                {order.printJobs[0] ? (
                  <Badge variant="neutral">{PRINT_STATUS_LABELS[order.printJobs[0].status] ?? order.printJobs[0].status}</Badge>
                ) : null}
              </div>
              <TicketPaper text={detail.receiptText} />
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function cnFallback(isComboChild: boolean): string {
  return isComboChild ? "py-1.5 pl-4 text-xs opacity-90" : "py-1.5";
}
