"use client";

import { formatCurrency, formatNumber } from "@dolphin/i18n";
import { Button, GlassPanel, PillBar, cn } from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import {
  FINANCE_DATE_RANGE_LABELS,
  FINANCE_DATE_RANGES,
  type FinanceDateRangeKey,
} from "@/schemas/finance";
import type { FinanceOverviewDto } from "./types";

const RANGES = FINANCE_DATE_RANGES.map((key) => ({
  id: key,
  label: FINANCE_DATE_RANGE_LABELS[key],
}));

interface FinanceSummaryTabProps {
  overview: FinanceOverviewDto;
  pendingShiftsCount: number;
  loading: boolean;
  posting: boolean;
  onSelectRange: (range: FinanceDateRangeKey) => void;
  onPostPending: () => void;
}

/** What came in, what went out and what is left, in that order. */
export function FinanceSummaryTab({
  overview,
  pendingShiftsCount,
  loading,
  posting,
  onSelectRange,
  onPostPending,
}: FinanceSummaryTabProps) {
  const { pnl, cashFlow, posSummary } = overview;

  return (
    <div className="flex flex-col gap-4">
      <PillBar
        items={RANGES}
        value={overview.range}
        onValueChange={(value) => onSelectRange(value as FinanceDateRangeKey)}
        ariaLabel="Fechas"
        className="max-w-full self-start"
      />

      {pendingShiftsCount > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-4 py-3 text-sm text-[var(--ink-primary)]"
        >
          <span>
            {pendingShiftsCount === 1
              ? "Falta sumar un corte de caja."
              : `Faltan por sumar ${pendingShiftsCount} cortes de caja.`}
          </span>
          <Button type="button" size="sm" variant="brand" loading={posting} onClick={onPostPending}>
            Sumar ahora
          </Button>
        </div>
      ) : null}

      <GlassPanel
        plane={1}
        radius="card"
        className={cn("flex max-w-2xl flex-col gap-4 p-5 sm:p-6", loading && "opacity-60")}
      >
        <div>
          <p className="text-sm text-[var(--ink-secondary)]">Te quedó</p>
          <p
            className={cn(
              "tabular-nums text-4xl font-semibold tracking-[-0.02em]",
              pnl.netProfitCents < 0
                ? "text-[var(--status-danger)]"
                : "text-[var(--ink-primary)]",
            )}
          >
            {formatCurrency(pnl.netProfitCents)}
          </p>
        </div>
        <Lines>
          <Line label="Vendiste (sin IVA)" cents={pnl.salesRevenueCents} />
          <Line label="Otros ingresos" cents={pnl.otherIncomeCents} hideIfZero />
          <Line label="Costo de lo que vendiste" cents={-pnl.cogsCents} hideIfZero />
          <Line label="Gastos" cents={-pnl.opexCents} />
          <Line label="Comisiones e intereses" cents={-pnl.financialExpensesCents} hideIfZero />
        </Lines>
        <p className="text-sm text-[var(--ink-secondary)]">
          Las ventas se suman al cerrar la caja.
          {pnl.cogsCents === 0 ? " Todavía no descuenta lo que te costaron los ingredientes." : ""}
        </p>
      </GlassPanel>

      <div className="flex max-w-2xl flex-col gap-3">
        <MoreOptions title="Lo que cobraste" hint="Cuentas, IVA y propinas">
          <Lines>
            <Line label="Cuentas cobradas" text={formatNumber(posSummary.ordersCount)} />
            <Line label="Consumo sin IVA" cents={posSummary.subtotalExclCents} />
            <Line label="IVA" cents={posSummary.taxCents} />
            <Line label="Propinas" cents={posSummary.tipCents} />
            <Line label="Total" cents={posSummary.totalCents} strong />
            <Line
              label={`Devoluciones (${posSummary.refundsCount})`}
              cents={-posSummary.refundsTotalCents}
              hideIfZero
            />
          </Lines>
        </MoreOptions>
        <MoreOptions title="Dónde está el dinero" hint="Entradas y salidas de efectivo y banco">
          <Lines>
            <Line label="Entró en efectivo" cents={cashFlow.cashInflowCents} />
            <Line label="Salió en efectivo" cents={-cashFlow.cashOutflowCents} />
            <Line label="Entró al banco" cents={cashFlow.bankInflowCents} />
            <Line label="Salió del banco" cents={-cashFlow.bankOutflowCents} />
            <Line label="Diferencia" cents={cashFlow.netCashFlowCents} strong />
          </Lines>
        </MoreOptions>
      </div>
    </div>
  );
}

function Lines({ children }: { children: React.ReactNode }) {
  return <dl className="divide-y divide-[var(--border-subtle)]">{children}</dl>;
}

function Line({
  label,
  cents = 0,
  text,
  strong,
  hideIfZero,
}: {
  label: string;
  cents?: number;
  text?: string;
  strong?: boolean;
  hideIfZero?: boolean;
}) {
  if (hideIfZero && cents === 0) return null;
  return (
    <div
      className={cn(
        "flex justify-between gap-4 py-2.5 text-base text-[var(--ink-primary)]",
        strong && "font-semibold",
      )}
    >
      <dt className={cn(!strong && "text-[var(--ink-secondary)]")}>{label}</dt>
      {/* Without this, "-0" would read as "-$0.00". */}
      <dd className="tabular-nums">{text ?? formatCurrency(cents === 0 ? 0 : cents)}</dd>
    </div>
  );
}
