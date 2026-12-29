"use client";

import { useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  cn,
  toast,
} from "@dolphin/ui";
import { applyOrderDiscountAction } from "@/actions/order-discount";
import type { PosOrderDetailDto, PosOrderLineDto } from "@/components/pos/types";
import { FormError } from "@/components/screen/FormError";
import { FULL_DISCOUNT_BPS, type OrderAllowanceDto } from "@/lib/order-controls";
import { ApprovalFields } from "./ApprovalFields";
import { NO_ANSWER_TEXT } from "@/lib/action-failure";

const REASONS = ["Cortesía de la casa", "Hubo un error", "Promoción", "Empleado"];
const PRESETS = [10, 15, 20, 50, 100];

export type DiscountTarget = PosOrderLineDto | "ACCOUNT";

interface DiscountDialogProps {
  order: PosOrderDetailDto;
  allowance: OrderAllowanceDto;
  /** Null while no discount is being given. */
  target: DiscountTarget | null;
  onClose: () => void;
  onOrderUpdated: (order: PosOrderDetailDto) => void;
}

/** Discount for one dish or for everything on the bill. */
export function DiscountDialog(props: DiscountDialogProps) {
  const { target, onClose } = props;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {target ? <DiscountForm {...props} target={target} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function DiscountForm({
  order,
  allowance,
  target,
  onClose,
  onOrderUpdated,
}: DiscountDialogProps & { target: DiscountTarget }) {
  const isAccount = target === "ACCOUNT";
  const currentBps = isAccount
    ? Math.max(0, ...order.lines.map((line) => (line.qty > 0 ? line.discountBps : 0)))
    : target.discountBps;
  const [percent, setPercent] = useState(currentBps > 0 ? String(currentBps / 100) : "");
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const discountBps = percent.trim() ? Math.round(Number(percent.replace(",", ".")) * 100) : 0;
  const needsPin = discountBps > allowance.maxDiscountBpsAlone;
  const soloPercent = allowance.maxDiscountBpsAlone / 100;

  async function apply(nextBps: number) {
    setSaving(true);
    setError(null);
    try {
      const res = await applyOrderDiscountAction({
        orderId: order.id,
        lineId: isAccount ? null : target.id,
        discountBps: nextBps,
        reason: nextBps > 0 ? reason.trim() : null,
        managerPin: nextBps > 0 && needsPin ? pin : null,
      });
      if (!res.ok) return setError(res.error);
      toast.success(nextBps > 0 ? "Descuento aplicado" : "Descuento quitado");
      onClose();
      onOrderUpdated(res.data.order);
    } catch {
      setError(NO_ANSWER_TEXT);
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!(discountBps > 0 && discountBps <= FULL_DISCOUNT_BPS)) {
      return setError("Escribe un descuento de 1% a 100%");
    }
    if (reason.trim().length < 3) return setError("Escribe por qué se da el descuento");
    if (needsPin && !pin) return setError("Pide a un gerente que ponga su PIN");
    void apply(discountBps);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Descuento</DialogTitle>
        <DialogDescription>
          {isAccount
            ? "A todo lo que ya está en la cuenta"
            : `${target.qty}× ${target.productNameSnapshot}`}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <div role="group" aria-label="Descuentos comunes" className="flex gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={discountBps === preset * 100}
              onClick={() => setPercent(String(preset))}
              className={cn(
                "spatial-focus-ring inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border text-sm font-medium tabular-nums",
                discountBps === preset * 100
                  ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--ink-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)]",
              )}
            >
              {preset}%
            </button>
          ))}
        </div>
        <FormField
          label="Porcentaje"
          required
          hint={
            soloPercent > 0 && soloPercent < 100
              ? `Hasta ${soloPercent}% no necesitas al gerente. 100% es una cortesía.`
              : undefined
          }
        >
          <Input
            value={percent}
            inputMode="decimal"
            maxLength={5}
            onChange={(event) => setPercent(event.target.value)}
          />
        </FormField>
      </div>

      <ApprovalFields
        reason={reason}
        onReasonChange={setReason}
        suggestions={REASONS}
        needsPin={needsPin}
        pin={pin}
        onPinChange={setPin}
      />

      <FormError message={error} />
      <DialogFooter>
        {currentBps > 0 ? (
          <Button type="button" variant="ghost" disabled={saving} onClick={() => void apply(0)}>
            Quitar descuento
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={onClose}>
            Volver
          </Button>
        )}
        <Button type="submit" variant="primary" loading={saving}>
          Aplicar
        </Button>
      </DialogFooter>
    </form>
  );
}
