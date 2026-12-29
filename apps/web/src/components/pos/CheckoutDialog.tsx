"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { applyOrderCashRounding, calculateCashChange } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  cn,
  toast,
} from "@dolphin/ui";
import { settleOrderAction } from "@/actions/pos-checkout";
import { readPrintDevice } from "@/components/printing/print-device";
import { createClientUuid } from "@/lib/client-uuid";
import { checkConnection, withTimeout } from "@/lib/connection";
import { MoreOptions } from "@/components/screen/MoreOptions";
import type { CheckoutAccount, DeviceCharge, SettledSale } from "./checkout-types";
import {
  CheckoutMethodPicker,
  CheckoutTipPicker,
  MissingShiftNotice,
  PaymentReferenceField,
} from "./CheckoutOptions";
import { CheckoutCashPane, CheckoutTenderList, type PendingTender } from "./CheckoutCashPane";
import {
  formatMxn,
  parsePesosInputToCents,
  type PosOrderDetailDto,
  type PosPaymentMethodDto,
  type PosSessionSummaryDto,
  type PosTerminalSummaryDto,
} from "./types";

const CHECKOUT_TOAST_ID = "checkout-result";
/** Long enough for a slow network; after that the charge can be repeated without risk. */
const SETTLE_TIMEOUT_MS = 15_000;

export function CheckoutDialog({
  open,
  onOpenChange,
  account,
  paymentMethods,
  terminal,
  activeSession,
  presetAmountCents,
  onPartialPayment,
  onSettled,
  onSaveOnDevice,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: CheckoutAccount;
  paymentMethods: PosPaymentMethodDto[];
  terminal: PosTerminalSummaryDto | null;
  activeSession: PosSessionSummaryDto | null;
  presetAmountCents?: number | null;
  onPartialPayment?: (order: PosOrderDetailDto) => void;
  onSettled: (sale: SettledSale) => void;
  /** Given while there is no internet: the charge stays on the device until it returns. */
  onSaveOnDevice?: (charge: DeviceCharge) => void;
}) {
  const router = useRouter();
  const [selectedMethodId, setSelectedMethodId] = useState(paymentMethods[0]?.id ?? "");
  const [tipBps, setTipBps] = useState<number | "custom">(0);
  const [customTipRaw, setCustomTipRaw] = useState("");
  const [partialAmountRaw, setPartialAmountRaw] = useState("");
  const [cashTenderRaw, setCashTenderRaw] = useState("");
  const [reference, setReference] = useState("");
  const [tenders, setTenders] = useState<PendingTender[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const attemptRef = useRef<{ content: string; uuids: string[] } | null>(null);

  const totalOrderPendingCents = account.pendingCents;
  // A courtesy closes without money, but still in a shift and with a ticket.
  const isFree = totalOrderPendingCents === 0;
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

  const isCash = !isFree && currentMethod?.bucket === "CASH";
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
    setReference("");
    setCustomTipRaw("");
    setTipBps(0);
  }

  function currentTender(method: PosPaymentMethodDto): PendingTender {
    return {
      key: createClientUuid(),
      paymentMethodId: method.id,
      methodName: method.name,
      bucket: method.bucket,
      amountCents: currentAmountCents,
      tipCents: currentTipCents,
      tenderedCents: isCash ? tenderedCents : null,
      reference: isCash ? null : reference.trim() || null,
    };
  }

  function handleAddTender() {
    if (!currentMethod || currentAmountCents <= 0) return;
    if (!activeSession) {
      toast.error("Abre la caja antes de cobrar");
      return;
    }
    if (isCash && !cashChange.isValid) {
      toast.error(cashChange.error ?? "Efectivo insuficiente");
      return;
    }
    setTenders((prev) => [...prev, currentTender(currentMethod)]);
    resetFields();
  }

  async function handleConfirmCheckout() {
    const finalPayments: PendingTender[] = [...tenders];
    if (remainingTargetCents > 0 && currentMethod && currentAmountCents > 0) {
      finalPayments.push(currentTender(currentMethod));
    }
    if (finalPayments.length === 0 && !isFree) {
      toast.error("Agrega al menos una forma de pago");
      return;
    }
    if (!activeSession) {
      toast.error("Abre la caja antes de cobrar");
      return;
    }

    const payments = finalPayments.map((p) => ({
      paymentMethodId: p.paymentMethodId,
      amountCents: p.amountCents,
      tipCents: p.tipCents,
      tenderedCents: p.tenderedCents,
      reference: p.reference,
    }));
    // Retrying the same charge keeps its identifiers, so the server registers it once.
    const content = JSON.stringify([account.orderId, payments]);
    if (attemptRef.current?.content !== content) {
      attemptRef.current = { content, uuids: payments.map(() => createClientUuid()) };
    }
    const { uuids } = attemptRef.current;
    const entries = payments.map((p, i) => ({ ...p, clientPaymentUuid: uuids[i] }));
    const changeCents = finalPayments.reduce(
      (sum, p) => sum + Math.max(0, (p.tenderedCents ?? 0) - p.amountCents - p.tipCents),
      0,
    );

    if (onSaveOnDevice || !account.orderId) {
      const billCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
      if (isFree || billCents < targetDueCents) {
        toast.error(
          isFree
            ? "Cerrar una cuenta sin cobro necesita internet"
            : `Faltan ${formatMxn(targetDueCents - billCents)} por cobrar`,
        );
        return;
      }
      onSaveOnDevice?.({
        payments: entries,
        billCents,
        totalCents: billCents + payments.reduce((sum, p) => sum + p.tipCents, 0),
        changeCents,
      });
      attemptRef.current = null;
      setTenders([]);
      resetFields();
      onOpenChange(false);
      return;
    }

    setSubmitting(true);
    try {
      const { deviceId, printerIds, printsReceipts } = readPrintDevice();
      const res = await withTimeout(
        settleOrderAction({
          orderId: account.orderId,
          allowPartial,
          payments: entries,
          device: { deviceId, printerIds, printsReceipts },
        }),
        SETTLE_TIMEOUT_MS,
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      // A paid account has its own notice; the pending warning, if any, no longer applies.
      toast.dismiss(CHECKOUT_TOAST_ID);
      if (!res.data.settled) toast.success("Pago registrado, falta el resto");
      attemptRef.current = null;
      setTenders([]);
      resetFields();
      onOpenChange(false);
      if (res.data.settled) {
        onSettled({
          receiptText: res.data.receiptText,
          receiptRoute: res.data.receiptRoute,
          totalCents: res.data.order.totalCents,
          changeCents,
        });
      } else {
        onPartialPayment?.(res.data.order);
      }
      router.refresh();
    } catch {
      const isOnline = await checkConnection();
      toast.error(isOnline ? "No pudimos confirmar el cobro" : "Se fue el internet", {
        description: isOnline
          ? "Toca Cobrar otra vez, sin volver a pasar la tarjeta. Se registra una sola vez."
          : "Toca Cobrar otra vez, sin volver a pasar la tarjeta. Se guarda en este equipo.",
        id: CHECKOUT_TOAST_ID,
        duration: 12_000,
      });
    } finally {
      setSubmitting(false);
    }
  }

  // Exactly what this confirmation registers: payments already added plus the current one.
  const chargeTotalCents =
    tenders.reduce((sum, t) => sum + t.amountCents + t.tipCents, 0) +
    (remainingTargetCents > 0 && currentAmountCents > 0 ? currentAmountCents + currentTipCents : 0);
  const noShift = !activeSession;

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
      <DialogContent className={isCash ? "max-w-2xl" : "max-w-md"}>
        <DialogHeader>
          <DialogTitle>
            {isFree ? "Cerrar sin cobro" : "Cobrar"} {account.title}
          </DialogTitle>
          <DialogDescription className={presetAmountCents ? undefined : "sr-only"}>
            {presetAmountCents
              ? "Cobro de una parte de la cuenta"
              : "Elige cómo paga y confirma el cobro"}
          </DialogDescription>
        </DialogHeader>

        <div className={cn("mt-3 grid gap-5", isCash && "md:grid-cols-[1.15fr_0.85fr]")}>
          <div className="flex flex-col gap-5">
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-[var(--ink-secondary)]">Por cobrar</span>
              <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums text-[var(--ink-primary)]">
                {formatMxn(remainingTargetCents)}
              </span>
            </p>
            {roundedResult.roundingDiffCents !== 0 ? (
              <p className="-mt-4 text-right text-sm text-[var(--ink-secondary)]">
                Redondeo {formatMxn(roundedResult.roundingDiffCents)}
              </p>
            ) : null}

            {isFree ? null : (
              <CheckoutMethodPicker
                methods={paymentMethods}
                selectedId={currentMethod?.id ?? ""}
                onSelect={setSelectedMethodId}
              />
            )}

            {noShift ? <MissingShiftNotice onOpenShift={() => router.push("/app/caja")} /> : null}

            {isFree ? null : (
              <>
                <CheckoutTipPicker
                  presets={tipPresets}
                  value={tipBps}
                  customRaw={customTipRaw}
                  onChange={setTipBps}
                  onCustomChange={setCustomTipRaw}
                />

                {isCash ? null : <PaymentReferenceField value={reference} onChange={setReference} />}

                <MoreOptions hint="Pagar con dos o más formas">
                  <div className="flex items-end gap-2">
                    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-[var(--ink-secondary)]">
                      Cuánto paga con {currentMethod?.name ?? "esta forma"}
                      <Input
                        value={partialAmountRaw}
                        onChange={(e) => setPartialAmountRaw(e.target.value)}
                        inputMode="decimal"
                        placeholder={(remainingTargetCents / 100).toFixed(2)}
                        className="tabular-nums"
                      />
                    </label>
                    <Button
                      type="button"
                      variant="glass"
                      disabled={remainingTargetCents <= 0 || currentAmountCents <= 0 || noShift}
                      onClick={handleAddTender}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Agregar pago
                    </Button>
                  </div>
                </MoreOptions>
              </>
            )}

            <CheckoutTenderList
              tenders={tenders}
              onRemove={(key) => setTenders((prev) => prev.filter((item) => item.key !== key))}
            />
          </div>

          {isCash ? (
            <CheckoutCashPane
              tenderedCents={tenderedCents}
              changeCents={cashChange.changeCents}
              isChangeValid={cashChange.isValid}
              cashTenderRaw={cashTenderRaw}
              onCashTenderChange={setCashTenderRaw}
            />
          ) : null}
        </div>

        <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 bg-[var(--canvas-base)] px-6 py-4">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={submitting}
            disabled={noShift || (isCash && !cashChange.isValid)}
            onClick={handleConfirmCheckout}
          >
            {isFree ? "Cerrar sin cobro" : `Cobrar ${formatMxn(chargeTotalCents)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
