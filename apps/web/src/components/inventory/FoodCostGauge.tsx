"use client";

import { formatCentsToMxn, type DishFoodCostResult } from "@dolphin/domain";
import { GlassPanel, StatusPill } from "@dolphin/ui";

interface FoodCostGaugeProps {
  costing: DishFoodCostResult | null;
  targetFoodCostPct?: number;
  hasMenuPrice: boolean;
  outputLabel: string;
  errorMessage?: string | null;
}

export function FoodCostGauge({
  costing,
  targetFoodCostPct = 30,
  hasMenuPrice,
  outputLabel,
  errorMessage,
}: FoodCostGaugeProps) {
  const pct = costing ? costing.foodCostPct.toNumber() : 0;
  const clampedRatio = Math.min(1, Math.max(0, pct / 60));
  const arcLength = 157;
  const dashOffset = arcLength * (1 - clampedRatio);

  const status = !hasMenuPrice
    ? { variant: "occupied" as const, label: "Sub-receta", stroke: "var(--accent-secondary)" }
    : pct <= targetFoodCostPct
      ? { variant: "available" as const, label: "Saludable", stroke: "var(--status-available)" }
      : pct <= targetFoodCostPct + 5
        ? { variant: "warning" as const, label: "En vigilancia", stroke: "var(--status-warning)" }
        : { variant: "danger" as const, label: "Fuera de rango", stroke: "var(--status-danger)" };

  return (
    <GlassPanel plane={2} radius="card" className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[var(--ink-primary)]">
          Escandallo en vivo
        </span>
        <StatusPill variant={status.variant}>{status.label}</StatusPill>
      </div>

      {errorMessage ? (
        <p className="rounded-[var(--radius-control)] bg-[var(--status-danger-soft)] p-3 text-xs text-[var(--ink-primary)]">
          {errorMessage}
        </p>
      ) : (
        <>
          <div className="flex flex-col items-center">
            <svg
              viewBox="0 0 140 82"
              className="h-28 w-44"
              role="img"
              aria-label={`Food Cost ${pct.toFixed(1)} por ciento`}
            >
              <path
                d="M 20 72 A 50 50 0 0 1 120 72"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M 20 72 A 50 50 0 0 1 120 72"
                fill="none"
                stroke={status.stroke}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={arcLength}
                strokeDashoffset={hasMenuPrice ? dashOffset : arcLength * 0.55}
              />
              <text
                x="70"
                y="60"
                textAnchor="middle"
                className="tabular-nums fill-[var(--ink-primary)] text-[20px] font-bold"
              >
                {hasMenuPrice ? `${pct.toFixed(1)}%` : formatCentsToMxn(costing?.totalCostCents ?? 0)}
              </text>
              <text
                x="70"
                y="76"
                textAnchor="middle"
                className="fill-[var(--ink-secondary)] text-[10px]"
              >
                {hasMenuPrice ? `Meta <= ${targetFoodCostPct}%` : `Costo por ${outputLabel}`}
              </text>
            </svg>
          </div>

          <div className="grid grid-cols-2 gap-2.5 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-3">
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Costo por {outputLabel}
              </div>
              <div className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
                {formatCentsToMxn(costing?.totalCostCents ?? 0)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">Precio de menú</div>
              <div className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
                {hasMenuPrice ? formatCentsToMxn(costing?.sellingPriceCents ?? 0) : "Uso interno"}
              </div>
            </div>
            {hasMenuPrice && costing ? (
              <>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">Margen bruto</div>
                  <div className="tabular-nums text-sm font-semibold text-[var(--status-available)]">
                    {formatCentsToMxn(costing.grossMarginCents)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">Margen %</div>
                  <div className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                    {costing.grossMarginPct.toFixed(1)}%
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </>
      )}
    </GlassPanel>
  );
}
