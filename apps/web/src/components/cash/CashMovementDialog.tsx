"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { formatCentsToMxn, toCentsFromPesos } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  GlassPanel,
  Input,
  NumericKeypad,
  toast,
} from "@dolphin/ui";
import { registerCashMovementAction } from "@/actions/cash";
import { esMxMessages } from "@/lib/i18n";

export interface CashMovementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  sessionCode: string;
}

const PRESET_REASONS: Record<"CASH_IN" | "CASH_OUT", readonly string[]> = {
  CASH_IN: ["Depósito para cambio", "Reembolso a caja", "Ajuste de fondo"],
  CASH_OUT: [
    "Compra de hielo",
    "Retiro parcial de seguridad",
    "Pago a proveedor en efectivo",
  ],
};

export function CashMovementDialog({
  open,
  onOpenChange,
  sessionId,
  sessionCode,
}: CashMovementDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [type, setType] = useState<"CASH_IN" | "CASH_OUT">("CASH_OUT");
  const [amountInput, setAmountInput] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const parsedNum = Number.parseFloat(amountInput || "0");
  const amountCents =
    Number.isFinite(parsedNum) && parsedNum > 0
      ? toCentsFromPesos(parsedNum)
      : 0;

  function resetAndClose(nextOpen: boolean) {
    if (!nextOpen) {
      setAmountInput("");
      setReason("");
      setError(null);
    }
    onOpenChange(nextOpen);
  }

  function handleSubmit() {
    if (amountCents <= 0) {
      setError("Ingresa un monto mayor a cero");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Describe el motivo del movimiento (mínimo 3 caracteres)");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await registerCashMovementAction({
        sessionId,
        type,
        amountCents,
        reason: reason.trim(),
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(
        `${type === "CASH_IN" ? "Entrada" : "Salida"} de ${formatCentsToMxn(amountCents)} registrada`,
      );
      resetAndClose(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{esMxMessages.cash.movements.title}</DialogTitle>
          <DialogDescription>
            Turno {sessionCode} · Queda auditado con tu operador activo
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={type === "CASH_IN" ? "brand" : "glass"}
              disabled={isPending}
              onClick={() => {
                setType("CASH_IN");
                setError(null);
              }}
            >
              <ArrowDownCircle className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.cash.movements.cashIn}</span>
            </Button>

            <Button
              type="button"
              variant={type === "CASH_OUT" ? "primary" : "glass"}
              disabled={isPending}
              onClick={() => {
                setType("CASH_OUT");
                setError(null);
              }}
            >
              <ArrowUpCircle className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.cash.movements.cashOut}</span>
            </Button>
          </div>

          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center justify-between px-4 py-3"
          >
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              {esMxMessages.cash.movements.amount}
            </span>
            <span className="tabular-nums text-2xl font-semibold text-[var(--ink-primary)]">
              {formatCentsToMxn(amountCents)}
            </span>
          </GlassPanel>

          <div className="flex justify-center">
            <NumericKeypad
              value={amountInput}
              onValueChange={(next) => {
                setAmountInput(next);
                if (error) setError(null);
              }}
              quickAmounts={[50, 100, 200, 500]}
              quickAmountMode="set"
              disabled={isPending}
              ariaLabel="Monto del movimiento"
            />
          </div>

          <FormField
            label={esMxMessages.cash.movements.reason}
            htmlFor="cash-movement-reason"
            required
          >
            <Input
              id="cash-movement-reason"
              value={reason}
              disabled={isPending}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder={esMxMessages.cash.movements.reasonPlaceholder}
            />
          </FormField>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_REASONS[type].map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={isPending}
                onClick={() => setReason(preset)}
                className="spatial-focus-ring min-h-11 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                {preset}
              </button>
            ))}
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-danger-soft)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
            >
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="glass"
            disabled={isPending}
            onClick={() => resetAndClose(false)}
          >
            {esMxMessages.common.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={isPending}
            onClick={handleSubmit}
          >
            <span>{esMxMessages.cash.movements.registerMovement}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
