"use client";

import { useState, type FormEvent } from "react";
import { formatNumber } from "@dolphin/i18n";
import { Button, FormField, Input, PillBar, toast } from "@dolphin/ui";
import { adjustCustomerPointsAction } from "@/actions/crm-customers";
import { FormError } from "@/components/screen/FormError";
import { esMxMessages } from "@/lib/i18n";
import type { LoyaltyLedgerEntryDto } from "./types";
import { NO_ANSWER_TEXT } from "@/lib/action-failure";

const copy = esMxMessages.loyalty.pointsAdjustment;

interface CustomerPointsPanelProps {
  customerId: string;
  currentBalance: number;
  onAdjusted: (result: { pointsBalance: number; entry: LoyaltyLedgerEntryDto }) => void;
}

/** Gives or takes points by hand, always with a reason. */
export function CustomerPointsPanel({
  customerId,
  currentBalance,
  onAdjusted,
}: CustomerPointsPanelProps) {
  const [direction, setDirection] = useState<"ADD" | "DEDUCT">("ADD");
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amount = Number.parseInt(points, 10) || 0;
  const nextBalance = currentBalance + (direction === "ADD" ? amount : -amount);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (amount <= 0) {
      setError("Escribe cuántos puntos.");
      return;
    }
    if (nextBalance < 0) {
      setError(`Solo tiene ${formatNumber(currentBalance)} puntos.`);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const result = await adjustCustomerPointsAction({
        customerId,
        direction,
        points: amount,
        reason,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(copy.success);
      setPoints("");
      setReason("");
      onAdjusted(result.data);
    } catch {
      setError(NO_ANSWER_TEXT);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <PillBar
        ariaLabel="Sumar o quitar puntos"
        className="self-start"
        value={direction}
        onValueChange={(value) => setDirection(value as "ADD" | "DEDUCT")}
        items={[
          { id: "ADD", label: copy.typeAdd },
          { id: "DEDUCT", label: copy.typeDeduct },
        ]}
      />
      <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
        <FormField label={copy.amount} htmlFor="points-amount" required>
          <Input
            id="points-amount"
            inputMode="numeric"
            value={points}
            onChange={(event) => setPoints(event.target.value.replace(/\D/g, ""))}
            className="tabular-nums"
          />
        </FormField>
        <FormField label={copy.reason} htmlFor="points-reason" required>
          <Input
            id="points-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={copy.reasonPlaceholder}
          />
        </FormField>
      </div>
      <FormError message={error} />
      <Button type="submit" variant="brand" className="self-start" loading={saving}>
        {amount > 0 && nextBalance >= 0
          ? `Guardar, quedará con ${formatNumber(nextBalance)}`
          : esMxMessages.common.save}
      </Button>
    </form>
  );
}
