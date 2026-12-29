"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatCentsToMxn } from "@dolphin/domain";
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
  PillBar,
  toast,
} from "@dolphin/ui";
import { registerCashMovementAction } from "@/actions/cash";
import { parsePesosInputToCents } from "@/components/pos/types";
import { FormError } from "@/components/screen/FormError";
import { esMxMessages } from "@/lib/i18n";
import { useActionTransition } from "@/lib/use-action-transition";

type MovementType = "CASH_IN" | "CASH_OUT";

const { movements: copy } = esMxMessages.cash;

const COMMON_REASONS: Record<MovementType, readonly string[]> = {
  CASH_OUT: ["Pago a proveedor", "Guardar dinero", "Compra de hielo"],
  CASH_IN: ["Cambio para la caja", "Devolución de dinero"],
};

export function CashMovementDialog({
  open,
  onOpenChange,
  sessionId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            Dinero que sale o entra a la caja sin ser una venta.
          </DialogDescription>
        </DialogHeader>
        {open ? <MovementForm sessionId={sessionId} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function MovementForm({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [type, setType] = useState<MovementType>("CASH_OUT");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const amountCents = parsePesosInputToCents(amount);
    if (amountCents <= 0) {
      setError("Escribe cuánto dinero es.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Escribe para qué es.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await registerCashMovementAction({
        sessionId,
        type,
        amountCents,
        reason: reason.trim(),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(
        `${type === "CASH_IN" ? "Entraron" : "Salieron"} ${formatCentsToMxn(amountCents)}`,
      );
      onClose();
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      <PillBar
        ariaLabel="Entrada o salida"
        className="self-start"
        value={type}
        onValueChange={(value) => setType(value as MovementType)}
        items={[
          { id: "CASH_OUT", label: copy.cashOut },
          { id: "CASH_IN", label: copy.cashIn },
        ]}
      />
      <FormField label={copy.amount} htmlFor="cash-movement-amount" required>
        <Input
          id="cash-movement-amount"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          placeholder="0"
          disabled={isPending}
          onChange={(event) => setAmount(event.target.value)}
          className="tabular-nums h-14 text-2xl font-semibold"
        />
      </FormField>
      <FormField label={copy.reason} htmlFor="cash-movement-reason" required>
        <Input
          id="cash-movement-reason"
          value={reason}
          disabled={isPending}
          onChange={(event) => setReason(event.target.value)}
        />
      </FormField>
      <div className="-mt-1 flex flex-wrap gap-2">
        {COMMON_REASONS[type].map((common) => (
          <Button
            key={common}
            type="button"
            variant="glass"
            size="sm"
            disabled={isPending}
            onClick={() => setReason(common)}
          >
            {common}
          </Button>
        ))}
      </div>
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={isPending}>
          {copy.registerMovement}
        </Button>
      </DialogFooter>
    </form>
  );
}
