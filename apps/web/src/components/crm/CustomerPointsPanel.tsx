"use client";

import { useState, type FormEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { formatNumber } from "@dolphin/i18n";
import {
  Button,
  FormField,
  GlassPanel,
  Input,
  toast,
} from "@dolphin/ui";
import { adjustCustomerPointsAction } from "@/actions/crm-customers";
import { esMxMessages } from "@/lib/i18n";
import type { LoyaltyLedgerEntryDto } from "./types";

interface CustomerPointsPanelProps {
  customerId: string;
  currentBalance: number;
  onAdjusted: (result: {
    pointsBalance: number;
    entry: LoyaltyLedgerEntryDto;
  }) => void;
}

export function CustomerPointsPanel({
  customerId,
  currentBalance,
  onAdjusted,
}: CustomerPointsPanelProps) {
  const [direction, setDirection] = useState<"ADD" | "DEDUCT">("ADD");
  const [pointsRaw, setPointsRaw] = useState("50");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const parsedPoints = Number.parseInt(pointsRaw, 10);
  const validPoints = Number.isInteger(parsedPoints) && parsedPoints > 0;
  const projectedBalance = validPoints
    ? direction === "ADD"
      ? currentBalance + parsedPoints
      : currentBalance - parsedPoints
    : currentBalance;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!validPoints) {
      toast.error("Ingresa una cantidad entera de puntos mayor a cero");
      return;
    }

    setSubmitting(true);
    try {
      const res = await adjustCustomerPointsAction({
        customerId,
        direction,
        points: parsedPoints,
        reason,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(esMxMessages.loyalty.pointsAdjustment.success);
      setReason("");
      onAdjusted({
        pointsBalance: res.data.pointsBalance,
        entry: res.data.entry,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
          {esMxMessages.loyalty.pointsAdjustment.title}
        </h3>
        <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
          Saldo actual: {formatNumber(currentBalance)} pts
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={direction === "ADD" ? "brand" : "glass"}
            className="min-h-11 justify-center"
            onClick={() => setDirection("ADD")}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.loyalty.pointsAdjustment.typeAdd}</span>
          </Button>
          <Button
            type="button"
            variant={direction === "DEDUCT" ? "danger" : "glass"}
            className="min-h-11 justify-center"
            onClick={() => setDirection("DEDUCT")}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.loyalty.pointsAdjustment.typeDeduct}</span>
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <FormField label={esMxMessages.loyalty.pointsAdjustment.amount} required>
            <Input
              type="number"
              min={1}
              max={1000000}
              step={1}
              value={pointsRaw}
              onChange={(e) => setPointsRaw(e.target.value)}
              className="tabular-nums"
              required
            />
          </FormField>

          <FormField label={esMxMessages.loyalty.pointsAdjustment.reason} required>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={esMxMessages.loyalty.pointsAdjustment.reasonPlaceholder}
              required
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span
            className={`tabular-nums text-xs font-medium ${
              projectedBalance < 0
                ? "text-[var(--status-danger)]"
                : "text-[var(--ink-secondary)]"
            }`}
          >
            Nuevo saldo proyectado: {formatNumber(projectedBalance)} pts
          </span>

          <Button
            type="submit"
            variant="primary"
            disabled={submitting || projectedBalance < 0 || !validPoints}
            className="min-h-11"
          >
            {submitting ? "Aplicando..." : esMxMessages.loyalty.pointsAdjustment.submit}
          </Button>
        </div>
      </form>
    </GlassPanel>
  );
}
