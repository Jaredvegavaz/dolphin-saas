"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import {
  Button,
  FormField,
  QuantityStepper,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { createRefundOrderAction } from "@/actions/pos-refunds";
import { ApprovalFields } from "@/components/orders/ApprovalFields";
import { FormError } from "@/components/screen/FormError";
import { formatMxn, type OrderDetailDrawerDto, type PosPaymentMethodDto } from "./types";

const REASONS = ["Se cobró de más", "El cliente devolvió un platillo", "Platillo equivocado"];

/** Gives back the money of dishes already paid. */
export function RefundPanel({
  orderId,
  refundableLines,
  paymentMethods,
  canRefundAlone,
  onRefunded,
}: {
  orderId: string;
  refundableLines: OrderDetailDrawerDto["refundableLines"];
  paymentMethods: readonly PosPaymentMethodDto[];
  canRefundAlone: boolean;
  onRefunded: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [paymentMethodId, setPaymentMethodId] = useState(paymentMethods[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = refundableLines
    .map((line) => ({ line, qty: qtys[line.lineId] ?? 0 }))
    .filter(({ qty }) => qty > 0);
  const totalCents = selected.reduce(
    (sum, { line, qty }) => sum + Math.round(line.unitTotalInclCents * qty),
    0,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected.length === 0) return setError("Elige qué platillos se devuelven");
    if (reason.trim().length < 3) return setError("Escribe por qué se devuelve");
    if (!canRefundAlone && !pin) return setError("Pide a un gerente que ponga su PIN");
    setSaving(true);
    setError(null);
    try {
      const res = await createRefundOrderAction({
        originalOrderId: orderId,
        paymentMethodId,
        reason: reason.trim(),
        managerPin: canRefundAlone ? null : pin,
        lines: selected.map(({ line, qty }) => ({ originalLineId: line.lineId, qty })),
      });
      if (!res.ok) return setError(res.error);
      toast.success(`Devolución ${res.data.orderNumber} hecha`);
      onRefunded();
      router.refresh();
    } catch {
      setError("No hay conexión. Revisa en Pedidos si la devolución se hizo antes de repetirla.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[var(--ink-primary)]">Devolver platillos</span>
        <Button
          type="button"
          size="sm"
          variant={open ? "ghost" : "danger"}
          onClick={() => setOpen((value) => !value)}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {open ? "No devolver" : "Hacer devolución"}
        </Button>
      </div>

      {open ? (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
          {refundableLines.map((line) => (
            <div key={line.lineId} className="flex items-center justify-between gap-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words text-[var(--ink-primary)]">
                  {line.productNameSnapshot}
                </p>
                <p className="tabular-nums text-[var(--ink-muted)]">
                  Hasta {line.remainingQty}, {formatMxn(line.unitTotalInclCents)} cada uno
                </p>
              </div>
              <QuantityStepper
                size="sm"
                min={0}
                max={line.remainingQty}
                value={qtys[line.lineId] ?? 0}
                onValueChange={(qty) => setQtys((prev) => ({ ...prev, [line.lineId]: qty }))}
              />
            </div>
          ))}

          <FormField label="Cómo se devuelve el dinero" required>
            <Select value={paymentMethodId} onValueChange={setPaymentMethodId}>
              <SelectTrigger>
                <SelectValue placeholder="Forma de pago" />
              </SelectTrigger>
              <SelectContent>
                {paymentMethods.map((method) => (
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
            needsPin={!canRefundAlone}
            pin={pin}
            onPinChange={setPin}
          />
          <FormError message={error} />
          <Button type="submit" variant="danger" loading={saving}>
            {totalCents > 0 ? `Devolver ${formatMxn(totalCents)}` : "Devolver"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
