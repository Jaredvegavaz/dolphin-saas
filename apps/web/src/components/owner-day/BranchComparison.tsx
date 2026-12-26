import type { BranchDay } from "@/lib/owner-day";
import { ChangeText } from "./ChangeText";
import { formatPesos } from "./format";

/** One card per branch on phones, one row on wider screens. The best seller goes first. */
export function BranchComparison({
  branches,
  onSelect,
}: {
  branches: readonly BranchDay[];
  onSelect: (branchId: string) => void;
}) {
  const top = Math.max(1, ...branches.map((branch) => branch.totals.salesCents));
  return (
    <ul className="divide-y divide-[var(--border-subtle)]">
      {branches.map(({ locationId, name, totals, lastWeek, hasMissingCosts }) => (
        <li key={locationId}>
          <button
            type="button"
            onClick={() => onSelect(locationId)}
            className="spatial-focus-ring grid w-full cursor-pointer grid-cols-2 gap-x-4 gap-y-3 px-4 py-4 text-left hover:bg-[var(--surface-subtle)] md:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))] md:items-center"
          >
            <span className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-base font-semibold text-[var(--ink-primary)]">{name}</span>
                <span className="text-lg font-semibold tabular-nums text-[var(--ink-primary)]">
                  {formatPesos(totals.salesCents)}
                </span>
              </span>
              <span className="block h-2" aria-hidden="true">
                <span
                  className="block h-full rounded-r-[4px] bg-[var(--accent-secondary)]"
                  style={{ width: `${Math.max(0, totals.salesCents / top) * 100}%` }}
                />
              </span>
            </span>
            <Cell label="Contra la semana pasada">
              <ChangeText changePct={lastWeek.changePct} className="text-sm" />
            </Cell>
            <Cell label="Cuentas">{totals.orders}</Cell>
            <Cell label="Promedio por cuenta">{formatPesos(totals.averageTicketCents)}</Cell>
            <Cell label="Ganancia">
              {formatPesos(totals.profitCents)}
              {totals.marginPct === null ? null : (
                <span className="font-normal text-[var(--ink-secondary)]">
                  {" "}
                  ({totals.marginPct}%)
                </span>
              )}
              {hasMissingCosts ? (
                <span className="block text-xs font-normal text-[var(--ink-secondary)]">
                  Faltan costos
                </span>
              ) : null}
            </Cell>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-xs text-[var(--ink-secondary)]">{label}</span>
      <span className="text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
        {children}
      </span>
    </span>
  );
}
