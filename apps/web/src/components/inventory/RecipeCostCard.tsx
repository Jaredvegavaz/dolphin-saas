"use client";

import { formatCentsToMxn, type DishFoodCostResult } from "@dolphin/domain";
import { GlassPanel, StatusPill } from "@dolphin/ui";
import { getFoodCostStatus, TARGET_FOOD_COST_PCT } from "./recipe-rows";

interface RecipeCostCardProps {
  costing: DishFoodCostResult | null;
  /** Price on the menu; null for something made to be used in other dishes. */
  priceCents: number | null;
  /** What one portion or unit is called: "pieza", "L". */
  unitLabel: string;
  errorMessage: string | null;
}

/** What the recipe costs and what is left, in pesos first. */
export function RecipeCostCard({
  costing,
  priceCents,
  unitLabel,
  errorMessage,
}: RecipeCostCardProps) {
  if (errorMessage || !costing || costing.totalCostCents === 0) {
    return (
      <GlassPanel plane={1} radius="card" className="p-4 text-sm text-[var(--ink-secondary)]">
        {errorMessage ?? "Agrega los ingredientes y aquí verás cuánto te cuesta."}
      </GlassPanel>
    );
  }

  if (priceCents === null) {
    return (
      <GlassPanel plane={1} radius="card" className="flex flex-col gap-1 p-4">
        <span className="text-sm text-[var(--ink-secondary)]">Te cuesta cada {unitLabel}</span>
        <span className="tabular-nums text-3xl font-semibold text-[var(--ink-primary)]">
          {formatCentsToMxn(costing.totalCostCents)}
        </span>
      </GlassPanel>
    );
  }

  const pct = Math.round(costing.foodCostPct.toNumber());
  const status = getFoodCostStatus(pct);
  const lines = [
    { label: "Lo vendes en", value: formatCentsToMxn(priceCents) },
    { label: "Te cuesta", value: `−${formatCentsToMxn(costing.totalCostCents)}` },
  ];

  return (
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
      <dl className="flex flex-col gap-1.5 text-sm">
        {lines.map((line) => (
          <div key={line.label} className="flex justify-between gap-3">
            <dt className="text-[var(--ink-secondary)]">{line.label}</dt>
            <dd className="tabular-nums text-[var(--ink-primary)]">{line.value}</dd>
          </div>
        ))}
        <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-[var(--border-subtle)] pt-2.5">
          <dt className="font-medium text-[var(--ink-primary)]">Te quedan</dt>
          <dd className="tabular-nums text-2xl font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(costing.grossMarginCents)}
          </dd>
        </div>
      </dl>
      <p className="text-sm text-[var(--ink-secondary)]">
        Los ingredientes se llevan el {pct}% del precio. Lo recomendable es {TARGET_FOOD_COST_PCT}%
        o menos. Falta restar IVA, renta y sueldos.
      </p>
      {status.variant === "available" ? null : (
        <StatusPill variant={status.variant} className="self-start">
          {status.label}
        </StatusPill>
      )}
    </GlassPanel>
  );
}
