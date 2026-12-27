"use client";

import { useState } from "react";
import { formatCurrency } from "@dolphin/i18n";
import { cn, GlassPanel, PillBar } from "@dolphin/ui";
import {
  BRANCH_SALES_PERIODS,
  type BranchSales,
  type BranchSalesPeriod,
} from "@/lib/branch-sales-periods";

const PERIOD_LABELS: Record<BranchSalesPeriod, string> = {
  day: "Hoy",
  week: "7 días",
  month: "Este mes",
};

/** For owners with several branches: what each one sold, side by side. */
export function BranchSalesCard({
  branches,
  activeId,
}: {
  branches: readonly BranchSales[];
  activeId: string;
}) {
  const [period, setPeriod] = useState<BranchSalesPeriod>("day");
  const total = branches.reduce((sum, branch) => sum + branch.cents[period], 0);
  const highest = Math.max(1, ...branches.map((branch) => branch.cents[period]));
  const openCount = branches.filter((branch) => branch.isOpen).length;
  const sorted = [...branches].sort((a, b) => b.cents[period] - a.cents[period]);

  return (
    <GlassPanel asChild plane={1} radius="card">
      <section aria-labelledby="branches-heading" className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="branches-heading"
              className="text-base font-semibold text-[var(--ink-primary)]"
            >
              Todas las sucursales
            </h2>
            <p className="text-sm text-[var(--ink-muted)]">
              {openCount} de {branches.length} abiertas
            </p>
          </div>
          <PillBar
            ariaLabel="Periodo"
            value={period}
            onValueChange={(id) => setPeriod(id as BranchSalesPeriod)}
            items={BRANCH_SALES_PERIODS.map((id) => ({ id, label: PERIOD_LABELS[id] }))}
          />
        </div>
        <p className="text-3xl font-semibold tracking-[-0.03em] tabular-nums text-[var(--ink-primary)]">
          {formatCurrency(total)}
        </p>
        <ul className="flex flex-col gap-3">
          {sorted.map((branch) => (
            <li key={branch.id} className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span
                  className={cn(
                    "truncate text-[var(--ink-primary)]",
                    branch.id === activeId && "font-semibold",
                  )}
                >
                  {branch.name}
                  {branch.isOpen ? null : (
                    <span className="font-normal text-[var(--ink-muted)]"> (cerrada)</span>
                  )}
                </span>
                <span className="tabular-nums text-[var(--ink-primary)]">
                  {formatCurrency(branch.cents[period])}
                </span>
              </span>
              <span aria-hidden="true" className="h-2 rounded-r-[4px] bg-[var(--surface-subtle)]">
                <span
                  className="block h-full rounded-r-[4px] bg-[var(--accent-primary)]"
                  style={{ width: `${(branch.cents[period] / highest) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </GlassPanel>
  );
}
