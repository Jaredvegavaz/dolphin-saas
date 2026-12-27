"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Printer, RotateCcw, TriangleAlert } from "lucide-react";
import {
  Badge,
  Button,
  FormField,
  GlassPanel,
  Input,
  QuantityStepper,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { createRefundOrderAction } from "@/actions/pos-refunds";
import { OrderTimeline } from "./OrderTimeline";
import { getOrderTitleWithFolio } from "./order-title";
import {
  formatMxn,
  type OrderDetailDrawerDto,
  type PosPaymentMethodDto,
  type PosPermissionsDto,
} from "./types";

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
  const router = useRouter();
  const [refundMode, setRefundMode] = useState(false);
  const [refundQtys, setRefundQtys] = useState<Record<string, number>>({});
  const [paymentMethodId, setPaymentMethodId] = useState(paymentMethods[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const order = detail?.order ?? null;
  const canRefund =
    Boolean(order) &&
    permissions.canVoidOrDiscount &&
    !order?.isRefund &&
    (order?.state === "PAID" || order?.state === "POSTED") &&
    (detail?.refundableLines.length ?? 0) > 0;

  const selectedRefundLines = (detail?.refundableLines ?? [])
    .map((line) => ({
      line,
      qty: refundQtys[line.lineId] ?? 0,
    }))
    .filter((entry) => entry.qty > 0);

  const estimatedRefundCents = selectedRefundLines.reduce(
    (sum, entry) => sum + Math.round(entry.line.unitTotalInclCents * entry.qty),
    0,
  );

  async function handleSubmitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!order || selectedRefundLines.length === 0) {
      toast.error("Selecciona al menos un artículo para devolver");
      return;
    }
    setSubmitting(true);
    try {
      const res = await createRefundOrderAction({
        originalOrderId: order.id,
        paymentMethodId: paymentMethodId || paymentMethods[0]?.id || "",
        reason,
        lines: selectedRefundLines.map((s) => ({
          originalLineId: s.line.lineId,
          qty: s.qty,
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Devolución ${res.data.orderNumber} emitida`);
      setRefundMode(false);
      setRefundQtys({});
      setReason("");
      onClose();
      onRefundCreated();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open={detail !== null}
      onOpenChange={(open) => {
        if (!open) {
          setRefundMode(false);
          setRefundQtys({});
          setReason("");
          onClose();
        }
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
              <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    Devolver platillos
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={refundMode ? "ghost" : "danger"}
                    onClick={() => setRefundMode((v) => !v)}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {refundMode ? "Cancelar" : "Hacer devolución"}
                  </Button>
                </div>

                {refundMode ? (
                  <form onSubmit={handleSubmitRefund} className="flex flex-col gap-3">
                    {detail.refundableLines.map((rl) => (
                      <div
                        key={rl.lineId}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-[var(--ink-primary)]">
                            {rl.productNameSnapshot}
                          </p>
                          <p className="tabular-nums text-[var(--ink-muted)]">
                            Máx. {rl.remainingQty} · {formatMxn(rl.unitTotalInclCents)} c/u
                          </p>
                        </div>
                        <QuantityStepper
                          size="sm"
                          min={0}
                          max={rl.remainingQty}
                          value={refundQtys[rl.lineId] ?? 0}
                          onValueChange={(qty) =>
                            setRefundQtys((prev) => ({ ...prev, [rl.lineId]: qty }))
                          }
                        />
                      </div>
                    ))}

                    <FormField label="Cómo se devuelve el dinero" required>
                      <Select
                        value={paymentMethodId || paymentMethods[0]?.id || ""}
                        onValueChange={setPaymentMethodId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Método de pago" />
                        </SelectTrigger>
                        <SelectContent>
                          {paymentMethods.map((pm) => (
                            <SelectItem key={pm.id} value={pm.id}>
                              {pm.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>

                    <FormField label="Motivo" required>
                      <Input
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Ej. Platillo equivocado o cancelación"
                        required
                      />
                    </FormField>

                    <Button
                      type="submit"
                      variant="danger"
                      loading={submitting}
                      disabled={selectedRefundLines.length === 0}
                    >
                      Emitir devolución ({formatMxn(-estimatedRefundCents)})
                    </Button>
                  </form>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)]">
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Ticket</span>
                {order.printJobs[0] ? (
                  <Badge variant="neutral">{PRINT_STATUS_LABELS[order.printJobs[0].status] ?? order.printJobs[0].status}</Badge>
                ) : null}
              </div>
              <pre className="max-h-60 overflow-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 font-mono text-xs leading-relaxed text-[var(--ink-primary)]">
                {detail.receiptText}
              </pre>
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
