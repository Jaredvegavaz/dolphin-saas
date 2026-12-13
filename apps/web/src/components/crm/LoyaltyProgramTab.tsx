"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Award, CheckCircle2, Sparkles } from "lucide-react";
import { formatCurrency, formatDateTime, formatNumber } from "@dolphin/i18n";
import {
  Badge,
  Button,
  FormField,
  GlassPanel,
  Input,
  StatusPill,
  Switch,
  toast,
} from "@dolphin/ui";
import { upsertLoyaltyProgramAction } from "@/actions/crm-loyalty";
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
  const [name, setName] = useState(program?.name ?? "Programa de Lealtad");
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
  const pointsPer100Mxn =
    earnCents && earnCents > 0 ? Math.floor(10_000 / earnCents) : 0;
  const hundredPointsValueCents =
    redeemCents && redeemCents > 0 ? redeemCents * 100 : 0;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsedEarn = parsePesosToCents(earnPesos);
    const parsedRedeem = parsePesosToCents(redeemPesos);
    const parsedMinRedeem = Number.parseInt(minRedeemPoints, 10);
    const parsedExpiry = hasExpiry ? Number.parseInt(expiryDays, 10) : null;

    if (parsedEarn === null || parsedEarn < 100) {
      toast.error("Ingresa un consumo válido por punto (mínimo $1.00 MXN)");
      return;
    }
    if (parsedRedeem === null || parsedRedeem < 1) {
      toast.error("Ingresa un valor de canje válido (mínimo $0.01 MXN)");
      return;
    }
    if (!Number.isInteger(parsedMinRedeem) || parsedMinRedeem < 0) {
      toast.error("El mínimo de puntos para canjear debe ser un entero >= 0");
      return;
    }
    if (
      hasExpiry &&
      (parsedExpiry === null ||
        !Number.isInteger(parsedExpiry) ||
        parsedExpiry < 1)
    ) {
      toast.error("Ingresa una vigencia válida en días (mínimo 1 día)");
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
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <GlassPanel plane={1} radius="card" className="p-5">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                {esMxMessages.loyalty.settings.title}
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                {esMxMessages.loyalty.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="text-sm font-medium text-[var(--ink-primary)]">
                {esMxMessages.loyalty.settings.enabled}
              </span>
              <Switch
                checked={isActive}
                onCheckedChange={setIsActive}
                disabled={!canManageLoyalty}
                aria-label={esMxMessages.loyalty.settings.enabled}
              />
            </div>
          </div>

          <FormField label="Nombre del club o programa" required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!canManageLoyalty}
              placeholder="Ej. Club Marea"
              required
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Consumo por 1 punto ($ MXN)"
              hint="Monto requerido para otorgar 1 punto"
              required
            >
              <Input
                value={earnPesos}
                onChange={(e) => setEarnPesos(e.target.value)}
                disabled={!canManageLoyalty}
                className="tabular-nums"
                inputMode="decimal"
                required
              />
            </FormField>

            <FormField
              label="Valor de 1 punto al canjear ($ MXN)"
              hint={esMxMessages.loyalty.settings.redeemRateHint}
              required
            >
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

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label={esMxMessages.loyalty.settings.minPointsToRedeem}
              required
            >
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

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--ink-primary)]">
                  {esMxMessages.loyalty.settings.expirationDays}
                </span>
                <Switch
                  checked={hasExpiry}
                  onCheckedChange={setHasExpiry}
                  disabled={!canManageLoyalty}
                  aria-label="Habilitar vigencia de puntos"
                />
              </div>
              <Input
                type="number"
                min={1}
                max={3650}
                step={1}
                value={hasExpiry ? expiryDays : ""}
                placeholder="Sin vencimiento"
                onChange={(e) => setExpiryDays(e.target.value)}
                disabled={!canManageLoyalty || !hasExpiry}
                className="tabular-nums"
              />
            </div>
          </div>

          {canManageLoyalty ? (
            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                variant="primary"
                className="min-h-11"
                disabled={submitting}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? "Guardando..."
                    : esMxMessages.loyalty.settings.saveSettings}
                </span>
              </Button>
            </div>
          ) : null}
        </form>
      </GlassPanel>

      <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award
              className="h-5 w-5 text-[var(--accent-secondary)]"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-[var(--ink-primary)]">
              Resumen de equivalencias
            </h3>
          </div>
          <StatusPill variant={isActive ? "available" : "neutral"}>
            {isActive ? "Activo" : "Pausado"}
          </StatusPill>
        </div>

        <div className="flex flex-col gap-3">
          <div className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-3.5">
            <span className="text-xs text-[var(--ink-muted)]">
              {esMxMessages.loyalty.settings.earnRule}
            </span>
            <p className="tabular-nums mt-1 text-sm font-semibold text-[var(--ink-primary)]">
              {formatNumber(pointsPer100Mxn)} pts por cada $100.00 MXN
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-[var(--ink-secondary)]">
              1 punto por cada{" "}
              {earnCents !== null ? formatCurrency(earnCents) : "—"} de consumo
            </p>
          </div>

          <div className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-3.5">
            <span className="text-xs text-[var(--ink-muted)]">
              {esMxMessages.loyalty.settings.redeemRule}
            </span>
            <p className="tabular-nums mt-1 text-sm font-semibold text-[var(--ink-primary)]">
              100 pts ={" "}
              {redeemCents !== null
                ? formatCurrency(hundredPointsValueCents)
                : "—"}{" "}
              en cuenta
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-[var(--ink-secondary)]">
              Canje mínimo desde {minRedeemPoints || "0"} pts
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--ink-muted)]">
            <Badge variant="neutral" size="sm">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {hasExpiry
                  ? `Vencimiento a ${expiryDays || "365"} días`
                  : "Puntos sin vencimiento"}
              </span>
            </Badge>
            {program ? (
              <span className="tabular-nums">
                Actualizado: {formatDateTime(program.updatedAtIso)}
              </span>
            ) : null}
          </div>
        </div>
      </GlassPanel>
    </div>
  );
}
