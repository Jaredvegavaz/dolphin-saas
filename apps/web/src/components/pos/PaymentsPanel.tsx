"use client";

import { useState, type FormEvent } from "react";
import {
  Button,
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { changePaymentMethodAction } from "@/actions/pos-payment-method";
import { ApprovalFields } from "@/components/orders/ApprovalFields";
import { FormError } from "@/components/screen/FormError";
import { formatMxn, type PosOrderPaymentDto, type PosPaymentMethodDto } from "./types";
import { NO_ANSWER_TEXT } from "@/lib/action-failure";

const REASONS = ["Se marcó la forma equivocada", "El cliente cambió de forma de pago"];

/** How an account was paid, and the way to correct it while the shift is open. */
export function PaymentsPanel({
  payments,
  paymentMethods,
  canChange,
  canChangeAlone,
  onChanged,
}: {
  payments: readonly PosOrderPaymentDto[];
  paymentMethods: readonly PosPaymentMethodDto[];
  canChange: boolean;
  canChangeAlone: boolean;
  onChanged: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [methodId, setMethodId] = useState("");
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = payments.filter((payment) => payment.status === "DONE" && !payment.isChange);
  if (done.length === 0) return null;

  function startEditing(payment: PosOrderPaymentDto) {
    setEditingId(payment.id);
    setMethodId("");
    setReason("");
    setPin("");
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>, paymentId: string) {
    event.preventDefault();
    if (!methodId) return setError("Elige cómo pagó en realidad");
    if (reason.trim().length < 3) return setError("Escribe por qué se cambia");
    if (!canChangeAlone && !pin) return setError("Pide a un gerente que ponga su PIN");
    setSaving(true);
    setError(null);
    try {
      const res = await changePaymentMethodAction({
        paymentId,
        paymentMethodId: methodId,
        reason: reason.trim(),
        managerPin: canChangeAlone ? null : pin,
      });
      if (!res.ok) return setError(res.error);
      toast.success("Forma de pago corregida");
      onChanged();
    } catch {
      setError(NO_ANSWER_TEXT);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Cómo pagó</h3>
      <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
        {done.map((payment) => (
          <li key={payment.id} className="flex flex-col gap-3 py-2">
            <div className="flex items-center justify-between gap-3 text-sm text-[var(--ink-primary)]">
              <span className="min-w-0">
                {payment.paymentMethodName}
                {payment.reference ? (
                  <span className="block text-[var(--ink-muted)]">{payment.reference}</span>
                ) : null}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-semibold tabular-nums">{formatMxn(payment.amountCents)}</span>
                {canChange && editingId !== payment.id ? (
                  <Button type="button" variant="ghost" onClick={() => startEditing(payment)}>
                    Corregir
                  </Button>
                ) : null}
              </span>
            </div>
            {editingId === payment.id ? (
              <form
                noValidate
                onSubmit={(event) => void handleSubmit(event, payment.id)}
                className="flex flex-col gap-3"
              >
                <FormField label="Cómo pagó en realidad" required>
                  <Select value={methodId} onValueChange={setMethodId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Forma de pago" />
                    </SelectTrigger>
                    <SelectContent>
                      {paymentMethods
                        .filter((method) => method.id !== payment.paymentMethodId)
                        .map((method) => (
                          <SelectItem key={method.id} value={method.id}>
                            {method.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <ApprovalFields
                  reason={reason}
                  onReasonChange={setReason}
                  suggestions={REASONS}
                  needsPin={!canChangeAlone}
                  pin={pin}
                  onPinChange={setPin}
                />
                <FormError message={error} />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" variant="primary" loading={saving}>
                    Guardar
                  </Button>
                </div>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
