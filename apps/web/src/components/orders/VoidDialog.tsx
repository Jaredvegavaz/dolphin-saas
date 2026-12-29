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
  Switch,
  toast,
} from "@dolphin/ui";
import { voidOrderAccountAction, voidOrderLineAction } from "@/actions/order-void";
import { formatMxn, type PosOrderDetailDto, type PosOrderLineDto } from "@/components/pos/types";
import { FormError } from "@/components/screen/FormError";
import type { OrderAllowanceDto } from "@/lib/order-controls";
import { ApprovalFields } from "./ApprovalFields";
import { NO_ANSWER_TEXT } from "@/lib/action-failure";

const REASONS = ["Error al anotar", "El cliente cambió de idea", "Tardó mucho", "Salió mal"];

export type VoidTarget =
  /** `keepQty` is how many stay on the bill. */
  { line: PosOrderLineDto; keepQty: number } | "ACCOUNT";

interface VoidDialogProps {
  order: PosOrderDetailDto;
  allowance: OrderAllowanceDto;
  /** Null while nothing is being cancelled. */
  target: VoidTarget | null;
  onClose: () => void;
  onOrderUpdated: (order: PosOrderDetailDto) => void;
  onAccountVoided: () => void;
}

/** Cancels a dish or a whole bill: always with a reason once the kitchen knew about it. */
export function VoidDialog(props: VoidDialogProps) {
  const { target, onClose } = props;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {target ? <VoidForm {...props} target={target} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function VoidForm({
  order,
  allowance,
  target,
  onClose,
  onOrderUpdated,
  onAccountVoided,
}: VoidDialogProps & { target: VoidTarget }) {
  const isAccount = target === "ACCOUNT";
  const activeLines = order.lines.filter((line) => line.qty > 0 && !line.comboParentLineId);
  const units = isAccount ? 0 : target.line.qty - target.keepQty;
  const isSent = isAccount
    ? activeLines.some((line) => line.sentQty > 0)
    : target.line.sentQty > target.keepQty;
  const isEmpty = isAccount && activeLines.length === 0;
  const needsReason = isSent || (isAccount && !isEmpty);
  const needsPin = isSent && !allowance.canVoidAlone;

  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [wasCooked, setWasCooked] = useState(
    () =>
      !isAccount &&
      (target.line.completedQty > target.keepQty ||
        target.line.kdsItemStatus === "READY" ||
        target.line.kdsItemStatus === "DELIVERED"),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsReason && reason.trim().length < 3) return setError("Escribe por qué se cancela");
    if (needsPin && !pin) return setError("Pide a un gerente que ponga su PIN");
    setSaving(true);
    setError(null);
    const approval = {
      orderId: order.id,
      reason: reason.trim() || null,
      managerPin: needsPin ? pin : null,
    };
    try {
      if (isAccount) {
        const res = await voidOrderAccountAction(approval);
        if (!res.ok) return setError(res.error);
        toast.success("Cuenta cancelada");
        onClose();
        onAccountVoided();
      } else {
        const res = await voidOrderLineAction({
          ...approval,
          lineId: target.line.id,
          keepQty: target.keepQty,
          wasCooked: isSent && wasCooked,
        });
        if (!res.ok) return setError(res.error);
        toast.success(isSent ? "Platillo cancelado y cocina avisada" : "Platillo quitado");
        onClose();
        onOrderUpdated(res.data.order);
      }
    } catch {
      setError(NO_ANSWER_TEXT);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{isAccount ? "Cancelar la cuenta" : "Cancelar platillo"}</DialogTitle>
        <DialogDescription>
          {isEmpty
            ? "Está vacía. Se cierra y la mesa queda libre."
            : isAccount
              ? `Son ${formatMxn(order.totalCents)}. No se va a cobrar nada.`
              : `${units}× ${target.line.productNameSnapshot}${isSent ? ", que cocina ya tiene" : ""}`}
        </DialogDescription>
      </DialogHeader>

      {needsReason ? (
        <ApprovalFields
          reason={reason}
          onReasonChange={setReason}
          suggestions={REASONS}
          needsPin={needsPin}
          pin={pin}
          onPinChange={setPin}
        />
      ) : null}

      {isSent && !isAccount ? (
        <label className="flex min-h-11 items-center justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-sm font-medium text-[var(--ink-primary)]">Ya se cocinó</span>
            <span className="text-sm text-[var(--ink-muted)]">
              Sus ingredientes salen del inventario como merma
            </span>
          </span>
          <Switch checked={wasCooked} onCheckedChange={setWasCooked} />
        </label>
      ) : null}

      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          No cancelar
        </Button>
        <Button type="submit" variant="danger" loading={saving}>
          {isAccount ? "Cancelar la cuenta" : "Cancelar platillo"}
        </Button>
      </DialogFooter>
    </form>
  );
}
