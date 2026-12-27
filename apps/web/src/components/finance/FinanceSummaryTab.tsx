"use client";

import { useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Landmark,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { LedgerAccountType } from "@dolphin/db";
import { formatCurrency, formatNumber, formatPercentFromBps } from "@dolphin/i18n";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  PillBar,
  type PillBarItem,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import {
  FINANCE_DATE_RANGES,
  FINANCE_DATE_RANGE_LABELS,
  type FinanceDateRangeKey,
} from "@/schemas/finance";
import type { FinanceOverviewDto } from "./types";

const ACCOUNT_TYPE_LABELS: Record<LedgerAccountType, string> = {
  ASSET_RECEIVABLE: "Activo circulante",
  ASSET_CASH: "Activo disponible",
  ASSET_CURRENT: "Activo circulante",
  LIABILITY_PAYABLE: "Pasivo por pagar",
  LIABILITY_CURRENT: "Pasivo circulante",
  EQUITY: "Capital",
  INCOME: "Ingresos",
  INCOME_OTHER: "Otros ingresos",
  EXPENSE: "Gastos",
  EXPENSE_COGS: "Costo de venta",
};

interface FinanceSummaryTabProps {
  overview: FinanceOverviewDto;
  pendingShiftsCount: number;
  loadingRange: boolean;
  onSelectRange: (range: FinanceDateRangeKey) => void;
  onGoToLedger: () => void;
}

export function FinanceSummaryTab({
  overview,
  pendingShiftsCount,
  loadingRange,
  onSelectRange,
  onGoToLedger,
}: FinanceSummaryTabProps) {
  const [onlyWithMovement, setOnlyWithMovement] = useState(true);
  const { pnl, cashFlow, posSummary } = overview;

  const marginBps =
    pnl.revenueCents > 0
      ? Math.round((pnl.netProfitCents * 10_000) / pnl.revenueCents)
      : 0;

  const rangeItems: PillBarItem[] = FINANCE_DATE_RANGES.map((key) => ({
    id: key,
    label: FINANCE_DATE_RANGE_LABELS[key],
  }));

  const visibleAccounts = onlyWithMovement
    ? overview.accounts.filter(
        (acc) => acc.periodDebitCents !== 0 || acc.periodCreditCents !== 0,
      )
    : overview.accounts;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillBar
          items={rangeItems}
          value={overview.range}
          onValueChange={(val) => onSelectRange(val as FinanceDateRangeKey)}
          ariaLabel="Periodo de análisis financiero"
        />

        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <Badge variant="neutral" size="md">
            <span className="tabular-nums">
              {overview.startDateStr} al {overview.endDateStr}
            </span>
          </Badge>
          <Badge variant="occupied" size="md">
            <span className="tabular-nums">
              {formatNumber(overview.postedMovesCount)} pólizas contabilizadas
            </span>
          </Badge>
        </div>
      </div>

      {pendingShiftsCount > 0 ? (
        <GlassPanel
          plane={1}
          radius="card"
          className="flex flex-wrap items-center justify-between gap-3 border-[var(--status-warning)]/30 p-4"
        >
          <div className="flex items-center gap-3 text-sm text-[var(--ink-primary)]">
            <Receipt
              className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <span>
              Cortes de caja por contabilizar en pólizas SAT:{" "}
              <strong className="tabular-nums">{pendingShiftsCount}</strong>
            </span>
          </div>
          <Button variant="brand" size="sm" onClick={onGoToLedger}>
            Ir a Pólizas SAT
          </Button>
        </GlassPanel>
      ) : null}

      <div
        className={`grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5 ${
          loadingRange ? "opacity-60" : ""
        }`}
      >
        <GlassPanel plane={1} radius="card" className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>{esMxMessages.finance.pnl.netRevenue}</span>
            <TrendingUp
              className="h-4 w-4 text-[var(--status-available)]"
              aria-hidden="true"
            />
          </div>
          <p className="tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {formatCurrency(pnl.revenueCents)}
          </p>
          <p className="tabular-nums text-xs text-[var(--ink-muted)]">
            Ventas: {formatCurrency(pnl.salesRevenueCents)} · Otros:{" "}
            {formatCurrency(pnl.otherIncomeCents)}
          </p>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>{esMxMessages.finance.pnl.cogs}</span>
            <TrendingDown
              className="h-4 w-4 text-[var(--ink-secondary)]"
              aria-hidden="true"
            />
          </div>
          <p className="tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {formatCurrency(pnl.cogsCents)}
          </p>
          <p className="tabular-nums text-xs text-[var(--ink-muted)]">
            Utilidad bruta: {formatCurrency(pnl.grossProfitCents)}
          </p>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>{esMxMessages.finance.pnl.operatingExpenses}</span>
            <ArrowDownRight
              className="h-4 w-4 text-[var(--status-warning)]"
              aria-hidden="true"
            />
          </div>
          <p className="tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {formatCurrency(pnl.opexCents)}
          </p>
          <p className="tabular-nums text-xs text-[var(--ink-muted)]">
            Ded.: {formatCurrency(pnl.deductibleOpexCents)} · No ded.:{" "}
            {formatCurrency(pnl.nonDeductibleOpexCents)}
          </p>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>{esMxMessages.finance.pnl.netIncome}</span>
            <Badge
              variant={pnl.netProfitCents >= 0 ? "available" : "danger"}
              size="sm"
            >
              <span className="tabular-nums">
                {formatPercentFromBps(marginBps, { decimals: 1 })}
              </span>
            </Badge>
          </div>
          <p
            className={`tabular-nums text-2xl font-semibold tracking-[-0.02em] ${
              pnl.netProfitCents >= 0
                ? "text-[var(--ink-primary)]"
                : "text-[var(--status-danger)]"
            }`}
          >
            {formatCurrency(pnl.netProfitCents)}
          </p>
          <p className="tabular-nums text-xs text-[var(--ink-muted)]">
            Operación: {formatCurrency(pnl.operatingProfitCents)}
          </p>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>Flujo neto de efectivo</span>
            <Wallet
              className="h-4 w-4 text-[var(--accent-secondary)]"
              aria-hidden="true"
            />
          </div>
          <p
            className={`tabular-nums text-2xl font-semibold tracking-[-0.02em] ${
              cashFlow.netCashFlowCents >= 0
                ? "text-[var(--ink-primary)]"
                : "text-[var(--status-danger)]"
            }`}
          >
            {formatCurrency(cashFlow.netCashFlowCents)}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--status-available)]" />
              {formatCurrency(cashFlow.totalInflowCents)}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <ArrowDownRight className="h-3.5 w-3.5 text-[var(--status-danger)]" />
              {formatCurrency(cashFlow.totalOutflowCents)}
            </span>
          </div>
        </GlassPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Resumen de ventas del periodo
            </h2>
            <Badge variant="neutral" size="sm">
              <span className="tabular-nums">
                {formatNumber(posSummary.ordersCount)} tickets pagados
              </span>
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[var(--ink-secondary)]">Subtotal neto</p>
              <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                {formatCurrency(posSummary.subtotalExclCents)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--ink-secondary)]">IVA de ventas</p>
              <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                {formatCurrency(posSummary.taxCents)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--ink-secondary)]">Propinas</p>
              <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                {formatCurrency(posSummary.tipCents)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--ink-secondary)]">Total cobrado</p>
              <p className="tabular-nums text-sm font-semibold text-[var(--accent-secondary)]">
                {formatCurrency(posSummary.totalCents)}
              </p>
            </div>
          </div>
          {posSummary.refundsCount > 0 ? (
            <p className="tabular-nums text-xs text-[var(--ink-muted)]">
              Devoluciones en el periodo: {posSummary.refundsCount} por{" "}
              {formatCurrency(posSummary.refundsTotalCents)}
            </p>
          ) : null}
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Desglose de flujo (Caja y Bancos)
            </h2>
            <Landmark
              className="h-4 w-4 text-[var(--accent-secondary)]"
              aria-hidden="true"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium text-[var(--ink-secondary)]">
                101 · Caja y efectivo
              </p>
              <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                {formatCurrency(cashFlow.cashNetCents)}
              </p>
              <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                +{formatCurrency(cashFlow.cashInflowCents)} / -
                {formatCurrency(cashFlow.cashOutflowCents)}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium text-[var(--ink-secondary)]">
                102 · Bancos nacionales
              </p>
              <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                {formatCurrency(cashFlow.bankNetCents)}
              </p>
              <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                +{formatCurrency(cashFlow.bankInflowCents)} / -
                {formatCurrency(cashFlow.bankOutflowCents)}
              </p>
            </div>
          </div>
        </GlassPanel>
      </div>

      <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              {esMxMessages.finance.accounts.title}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Movimientos contables del periodo por cuenta agrupadora del SAT.
            </p>
          </div>
          <Button
            variant="glass"
            size="sm"
            onClick={() => setOnlyWithMovement((prev) => !prev)}
          >
            {onlyWithMovement
              ? "Ver todas las cuentas"
              : "Solo con movimiento"}
          </Button>
        </div>

        {visibleAccounts.length === 0 ? (
          <EmptyState
            icon={<Landmark className="h-6 w-6" />}
            title="Sin movimientos en este periodo"
            description="Contabiliza un corte de caja o registra un gasto para reflejar saldos en las cuentas SAT."
          />
        ) : (
          <div role="region" aria-label="Movimientos por cuenta" tabIndex={0} className="spatial-focus-ring overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)]">
                  <th className="py-2.5 pr-4 font-medium">
                    {esMxMessages.finance.accounts.code}
                  </th>
                  <th className="py-2.5 pr-4 font-medium">
                    {esMxMessages.finance.accounts.name}
                  </th>
                  <th className="py-2.5 pr-4 font-medium">
                    {esMxMessages.finance.accounts.type}
                  </th>
                  <th className="py-2.5 pr-4 text-right font-medium">
                    {esMxMessages.finance.journal.debit}
                  </th>
                  <th className="py-2.5 pr-4 text-right font-medium">
                    {esMxMessages.finance.journal.credit}
                  </th>
                  <th className="py-2.5 text-right font-medium">Saldo neto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {visibleAccounts.map((acc) => (
                  <tr key={acc.id} className="text-[var(--ink-primary)]">
                    <td className="py-2.5 pr-4 font-mono text-xs font-medium text-[var(--accent-secondary)] tabular-nums">
                      {acc.code}
                    </td>
                    <td className="py-2.5 pr-4 font-medium">{acc.name}</td>
                    <td className="py-2.5 pr-4 text-xs text-[var(--ink-secondary)]">
                      {ACCOUNT_TYPE_LABELS[acc.accountType]}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {formatCurrency(acc.periodDebitCents)}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {formatCurrency(acc.periodCreditCents)}
                    </td>
                    <td className="py-2.5 text-right font-medium tabular-nums">
                      {formatCurrency(acc.periodNetCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
