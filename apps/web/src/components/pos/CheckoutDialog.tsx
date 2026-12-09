"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CreditCard, Plus, TriangleAlert } from "lucide-react";
import { applyOrderCashRounding, calculateCashChange } from "@dolphin/domain";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  GlassPanel,
  Input,
  cn,
  toast,
} from "@dolphin/ui";
import { settleOrderAction } from "@/actions/pos-checkout";
import { CheckoutCashPane, CheckoutTenderList, type PendingTender } from "./CheckoutCashPane";
import {
  formatMxn,
  parsePesosInputToCents,
  type PosOrderDetailDto,
  type PosPaymentMethodDto,
  type PosSessionSummaryDto,
  type PosTerminalSummaryDto,
} from "./types";

export function CheckoutDialog({
  open,
  onOpenChange,
  order,
  paymentMethods,
  terminal,
  activeSession,
  presetAmountCents,
  onSettled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PosOrderDetailDto;
  paymentMethods: PosPaymentMethodDto[];
  terminal: PosTerminalSummaryDto | null;
  activeSession: PosSessionSummaryDto | null;
  presetAmountCents?: number | null;
  onSettled: (nextOrder: PosOrderDetailDto, settled: boolean, receiptText: string | null) => void;
}) {
  const router = useRouter();
  const [selectedMethodId, setSelectedMethodId] = useState(paymentMethods[0]?.id ?? "");
  const [tipBps, setTipBps] = useState<number | "custom">(0);
  const [customTipRaw, setCustomTipRaw] = useState("");
  const [partialAmountRaw, setPartialAmountRaw] = useState("");
  const [cashTenderRaw, setCashTenderRaw] = useState("");
  const [tenders, setTenders] = useState<PendingTender[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const alreadyPaidBill = order.payments
    .filter((p) => p.status === "DONE" && !p.isChange)
    .reduce((sum, p) => sum + (p.amountCents - p.tipCents), 0);
  const totalOrderPendingCents = Math.max(
    0,
    order.totalCents - order.tipCents - order.roundingDiffCents - alreadyPaidBill,
  );
  const targetDueCents =
    presetAmountCents && presetAmountCents > 0
      ? Math.min(presetAmountCents, totalOrderPendingCents)
      : totalOrderPendingCents;
  const allowPartial = Boolean(presetAmountCents && presetAmountCents < totalOrderPendingCents);

  const allocatedSoFarCents = tenders.reduce((sum, t) => sum + t.amountCents, 0);
  const remainingTargetCents = Math.max(0, targetDueCents - allocatedSoFarCents);
  const currentMethod =
    paymentMethods.find((m) => m.id === selectedMethodId) ?? paymentMethods[0] ?? null;

  const tipPresets =
    terminal && terminal.tipPresetBps.length > 0
      ? [0, ...terminal.tipPresetBps]
      : [0, 1000, 1500, 2000];

  const currentAmountCents =
    partialAmountRaw.trim().length > 0
      ? Math.min(remainingTargetCents, parsePesosInputToCents(partialAmountRaw))
      : remainingTargetCents;
  const currentTipCents =
    tipBps === "custom"
      ? parsePesosInputToCents(customTipRaw)
      : Math.round((currentAmountCents * tipBps) / 10000);

  const isCash = currentMethod?.bucket === "CASH";
  const roundingRule =
    terminal && terminal.roundingIncrementCents > 1
      ? { incrementCents: terminal.roundingIncrementCents, method: "HALF_UP" as const }
      : null;
  const nonCashTotal =
    tenders.filter((t) => t.bucket !== "CASH").reduce((s, t) => s + t.amountCents, 0) +
    (!isCash ? currentAmountCents : 0);

  const roundedResult = isCash
    ? applyOrderCashRounding({
        totalCents: targetDueCents,
        nonCashPaidCents: nonCashTotal,
        rule: roundingRule,
        onlyRoundCashMethod: terminal?.onlyRoundCashMethod ?? true,
      })
    : { roundedOrderTotalCents: targetDueCents, cashDueCents: 0, roundingDiffCents: 0 };

  const cashChargeWithTip = currentAmountCents + currentTipCents;
  const tenderedCents =
    cashTenderRaw.trim().length > 0 ? parsePesosInputToCents(cashTenderRaw) : cashChargeWithTip;
  const cashChange = isCash
    ? calculateCashChange(cashChargeWithTip, tenderedCents)
    : { isValid: true, changeCents: 0 };

  function resetFields() {
    setPartialAmountRaw("");
    setCashTenderRaw("");
    setCustomTipRaw("");
    setTipBps(0);
  }

  function handleAddTender() {
    if (!currentMethod || currentAmountCents <= 0) return;
    if (isCash && !activeSession) {
      toast.error("Debes abrir un turno de caja antes de recibir efectivo");
      return;
    }
    if (isCash && !cashChange.isValid) {
      toast.error(cashChange.error ?? "Efectivo insuficiente");
      return;
    }
    setTenders((prev) => [
      ...prev,
      {
        key: `${currentMethod.id}-${Date.now()}`,
        paymentMethodId: currentMethod.id,
        methodName: currentMethod.name,
        bucket: currentMethod.bucket,
        amountCents: currentAmountCents,
        tipCents: currentTipCents,
        tenderedCents: isCash ? tenderedCents : null,
      },
    ]);
    resetFields();
  }

  async function handleConfirmCheckout() {
    const finalPayments: PendingTender[] = [...tenders];
    if (remainingTargetCents > 0 && currentMethod && currentAmountCents > 0) {
      finalPayments.push({
        key: "final",
        paymentMethodId: currentMethod.id,
        methodName: currentMethod.name,
        bucket: currentMethod.bucket,
        amountCents: currentAmountCents,
        tipCents: currentTipCents,
        tenderedCents: isCash ? tenderedCents : null,
      });
    }
    if (finalPayments.length === 0) {
      toast.error("Agrega al menos una forma de pago");
      return;
    }
    if (finalPayments.some((p) => p.bucket === "CASH") && !activeSession) {
      toast.error("Abre un turno de caja en Finanzas antes de cobrar efectivo");
      return;
    }

    setSubmitting(true);
    try {
      const res = await settleOrderAction({
        orderId: order.id,
        allowPartial,
        payments: finalPayments.map((p) => ({
          paymentMethodId: p.paymentMethodId,
          amountCents: p.amountCents,
          tipCents: p.tipCents,
          tenderedCents: p.tenderedCents,
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.settled
          ? `Cuenta cobrada · Ticket ${res.data.order.ticketCode}`
          : "Pago parcial registrado",
      );
      setTenders([]);
      resetFields();
      onOpenChange(false);
      onSettled(res.data.order, res.data.settled, res.data.receiptText);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  const cashBlocked = isCash && !activeSession;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setTenders([]);
          resetFields();
        }
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Cobrar {order.orderNumber}</DialogTitle>
          <DialogDescription>
            {presetAmountCents
              ? "Pago de parte dividida"
              : "Pago total o mixto con múltiples métodos"}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 grid gap-4 md:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col gap-3">
            <GlassPanel plane={1} radius="card" className="flex items-center justify-between p-3">
              <div>
                <span className="text-xs text-[var(--ink-secondary)]">Saldo por cobrar</span>
                <p className="tabular-nums text-2xl font-semibold text-[var(--ink-primary)]">
                  {formatMxn(remainingTargetCents)}
                </p>
              </div>
              {roundedResult.roundingDiffCents !== 0 ? (
                <Badge variant="neutral">
                  Redondeo {formatMxn(roundedResult.roundingDiffCents)}
                </Badge>
              ) : null}
            </GlassPanel>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Propina voluntaria
              </span>
              <div className="flex flex-wrap gap-1.5">
                {tipPresets.map((bps) => (
                  <button
                    key={bps}
                    type="button"
                    onClick={() => setTipBps(bps)}
                    className={cn(
                      "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-3 text-xs font-semibold tabular-nums",
                      tipBps === bps
                        ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                        : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
                    )}
                  >
                    {Math.round(bps / 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTipBps("custom")}
                  className={cn(
                    "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-3 text-xs font-semibold",
                    tipBps === "custom"
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                      : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
                  )}
                >
                  Otra
                </button>
              </div>
              {tipBps === "custom" ? (
                <Input
                  value={customTipRaw}
                  onChange={(e) => setCustomTipRaw(e.target.value)}
                  placeholder="Monto propina en MXN (ej. 50.00)"
                  className="mt-1 tabular-nums"
                />
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Forma de pago
              </span>
              <div className="grid grid-cols-2 gap-2">
                {paymentMethods.map((pm) => {
                  const active = pm.id === (currentMethod?.id ?? "");
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setSelectedMethodId(pm.id)}
                      className={cn(
                        "spatial-focus-ring flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-left text-xs font-medium",
                        active
                          ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] font-semibold text-[var(--ink-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)]",
                      )}
                    >
                      {pm.bucket === "CASH" ? (
                        <Banknote className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{pm.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {cashBlocked ? (
              <div className="flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--status-danger-soft)] p-2.5 text-xs text-[var(--ink-primary)]">
                <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
                <span>No hay un turno de caja abierto para aceptar pagos en efectivo.</span>
              </div>
            ) : null}

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <span className="text-xs text-[var(--ink-secondary)]">
                  Monto a aplicar (vacío = saldo)
                </span>
                <Input
                  value={partialAmountRaw}
                  onChange={(e) => setPartialAmountRaw(e.target.value)}
                  placeholder={(remainingTargetCents / 100).toFixed(2)}
                  className="mt-1 tabular-nums"
                />
              </div>
              <Button
                type="button"
                variant="glass"
                disabled={remainingTargetCents <= 0 || currentAmountCents <= 0 || cashBlocked}
                onClick={handleAddTender}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Abonar
              </Button>
            </div>

            <CheckoutTenderList
              tenders={tenders}
              onRemove={(key) => setTenders((prev) => prev.filter((item) => item.key !== key))}
            />
          </div>

          <CheckoutCashPane
            isCash={Boolean(isCash)}
            currentMethod={currentMethod}
            currentAmountCents={currentAmountCents}
            currentTipCents={currentTipCents}
            tenderedCents={tenderedCents}
            changeCents={cashChange.changeCents}
            isChangeValid={cashChange.isValid}
            cashTenderRaw={cashTenderRaw}
            onCashTenderChange={setCashTenderRaw}
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={submitting}
            disabled={cashBlocked || (isCash && !cashChange.isValid)}
            onClick={handleConfirmCheckout}
          >
            Confirmar cobro
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
