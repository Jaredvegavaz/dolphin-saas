"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency, formatNumber } from "@dolphin/i18n";
import { Button, FormField, Input, toast } from "@dolphin/ui";
import { upsertLoyaltyProgramAction } from "@/actions/crm-loyalty";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import { formatCentsToInput, parsePesosToCents } from "@/schemas/crm";
import type { LoyaltyProgramDto } from "./types";

interface LoyaltyProgramTabProps {
  program: LoyaltyProgramDto | null;
  canManageLoyalty: boolean;
  onSaved: (program: LoyaltyProgramDto) => void;
}

export function LoyaltyProgramTab({
  program,
  canManageLoyalty,
  onSaved,
}: LoyaltyProgramTabProps) {
  const router = useRouter();
  const [name, setName] = useState(program?.name ?? "Programa de lealtad");
  const [earnPesos, setEarnPesos] = useState(
    formatCentsToInput(program?.earnCentsPerPoint ?? 1000),
  );
  const [redeemPesos, setRedeemPesos] = useState(
    formatCentsToInput(program?.redeemCentsPerPoint ?? 100),
  );
  const [minRedeemPoints, setMinRedeemPoints] = useState(
    String(program?.minRedeemPoints ?? 50),
  );
  const [hasExpiry, setHasExpiry] = useState(
    program ? program.pointsExpiryDays !== null : true,
  );
  const [expiryDays, setExpiryDays] = useState(
    String(program?.pointsExpiryDays ?? 365),
  );
  const [isActive, setIsActive] = useState(program?.isActive ?? true);
  const [submitting, setSubmitting] = useState(false);

  const earnCents = parsePesosToCents(earnPesos);
  const redeemCents = parsePesosToCents(redeemPesos);
  // The rule told with one bill, which is easier to judge than two rates.
  const exampleCents = 50_000;
  const examplePoints = earnCents && earnCents > 0 ? Math.floor(exampleCents / earnCents) : 0;
  const exampleValueCents = examplePoints * (redeemCents ?? 0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsedEarn = parsePesosToCents(earnPesos);
    const parsedRedeem = parsePesosToCents(redeemPesos);
    const parsedMinRedeem = Number.parseInt(minRedeemPoints, 10);
    const parsedExpiry = hasExpiry ? Number.parseInt(expiryDays, 10) : null;

    if (parsedEarn === null || parsedEarn < 100) {
      toast.error("Escribe por cuánto se gana un punto (mínimo $1)");
      return;
    }
    if (parsedRedeem === null || parsedRedeem < 1) {
      toast.error("Escribe cuánto vale cada punto");
      return;
    }
    if (!Number.isInteger(parsedMinRedeem) || parsedMinRedeem < 0) {
      toast.error("Los puntos mínimos deben ser un número entero");
      return;
    }
    if (
      hasExpiry &&
      (parsedExpiry === null ||
        !Number.isInteger(parsedExpiry) ||
        parsedExpiry < 1)
    ) {
      toast.error("Escribe en cuántos días se vencen");
      return;
    }

    setSubmitting(true);
    try {
      const res = await upsertLoyaltyProgramAction({
        id: program?.id,
        name,
        earnCentsPerPoint: parsedEarn,
        redeemCentsPerPoint: parsedRedeem,
        minRedeemPoints: parsedMinRedeem,
        pointsExpiryDays: parsedExpiry,
        isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(esMxMessages.loyalty.settings.saved);
      onSaved(res.data);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-xl flex-col gap-4">
      <SettingRow
        label="Dar puntos a mis clientes"
        description="Juntan puntos en cada compra y los usan para pagar menos."
        checked={isActive}
        disabled={!canManageLoyalty}
        onCheckedChange={setIsActive}
      />

      {isActive ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Dan 1 punto por cada (pesos)" required>
              <Input
                value={earnPesos}
                onChange={(e) => setEarnPesos(e.target.value)}
                disabled={!canManageLoyalty}
                className="tabular-nums"
                inputMode="decimal"
                required
              />
            </FormField>
            <FormField label="Cada punto vale (pesos)" required>
              <Input
                value={redeemPesos}
                onChange={(e) => setRedeemPesos(e.target.value)}
                disabled={!canManageLoyalty}
                className="tabular-nums"
                inputMode="decimal"
                required
              />
            </FormField>
          </div>
          <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
            En una cuenta de {formatCurrency(exampleCents)}, tu cliente gana{" "}
            {formatNumber(examplePoints)} puntos, que valen {formatCurrency(exampleValueCents)} en su
            siguiente visita.
          </p>

          <MoreOptions hint="Nombre, mínimo para usarlos y vencimiento">
            <FormField label="Nombre del programa" required>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canManageLoyalty}
                placeholder="Ej. Club Marea"
                required
              />
            </FormField>
            <FormField label="Puntos mínimos para usarlos" required>
              <Input
                type="number"
                min={0}
                step={1}
                value={minRedeemPoints}
                onChange={(e) => setMinRedeemPoints(e.target.value)}
                disabled={!canManageLoyalty}
                className="tabular-nums"
                required
              />
            </FormField>
            <SettingRow
              label="Los puntos se vencen"
              checked={hasExpiry}
              disabled={!canManageLoyalty}
              onCheckedChange={setHasExpiry}
            />
            {hasExpiry ? (
              <FormField label="Se vencen después de (días)">
                <Input
                  type="number"
                  min={1}
                  max={3650}
                  step={1}
                  value={expiryDays}
                  onChange={(e) => setExpiryDays(e.target.value)}
                  disabled={!canManageLoyalty}
                  className="tabular-nums"
                />
              </FormField>
            ) : null}
          </MoreOptions>
        </>
      ) : null}

      {canManageLoyalty ? (
        <Button type="submit" variant="primary" loading={submitting} className="self-start">
          Guardar
        </Button>
      ) : null}
    </form>
  );
}
