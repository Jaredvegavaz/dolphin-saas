"use client";

import { useMemo, useState } from "react";
import { Plus, Receipt, Search } from "lucide-react";
import type { ExpensePaidBy } from "@dolphin/db";
import { formatCurrency, formatDate } from "@dolphin/i18n";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Input,
  StatusPill,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import {
  EXPENSE_CATEGORY_BY_CODE,
  type ExpenseCategoryCode,
} from "@/schemas/finance";
import type { ExpenseClaimDto } from "./types";

interface FinanceExpensesTabProps {
  expenses: ExpenseClaimDto[];
  timeZone: string;
  onOpenNewExpense: () => void;
}

const PAID_BY_LABELS: Record<ExpensePaidBy, string> = {
  COMPANY_CASH_DRAWER: esMxMessages.finance.expenses.sources.cashDrawer,
  COMPANY_BANK: esMxMessages.finance.expenses.sources.bank,
  EMPLOYEE_REIMBURSE: esMxMessages.finance.expenses.sources.reimburse,
};

export function FinanceExpensesTab({
  expenses,
  timeZone,
  onOpenNewExpense,
}: FinanceExpensesTabProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredExpenses = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    if (!needle) return expenses;
    return expenses.filter(
      (exp) =>
        exp.description.toLowerCase().includes(needle) ||
        exp.categoryAccountCode.toLowerCase().includes(needle) ||
        (exp.supplierName?.toLowerCase().includes(needle) ?? false) ||
        (exp.supplierRfc?.toLowerCase().includes(needle) ?? false) ||
        (exp.moveNumber?.toLowerCase().includes(needle) ?? false),
    );
  }, [expenses, searchQuery]);

  const totalDisplayedCents = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amountTotalCents, 0),
    [filteredExpenses],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar concepto, proveedor, RFC o póliza..."
            className="pl-10"
            aria-label="Buscar gastos"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral" size="md">
            <span className="tabular-nums">
              Total listado: {formatCurrency(totalDisplayedCents)}
            </span>
          </Badge>
          <Button variant="primary" size="md" onClick={onOpenNewExpense}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {esMxMessages.finance.expenses.newExpense}
          </Button>
        </div>
      </div>

      {filteredExpenses.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title={esMxMessages.finance.expenses.empty}
          description="Captura pagos de caja chica, banco o reembolsos de colaboradores con su póliza SAT automática."
          action={
            <Button variant="primary" onClick={onOpenNewExpense}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {esMxMessages.finance.expenses.newExpense}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filteredExpenses.map((exp) => {
            const catMeta =
              EXPENSE_CATEGORY_BY_CODE[
                exp.categoryAccountCode as ExpenseCategoryCode
              ];
            const isDeductible = exp.categoryAccountCode !== "601.83.01";

            return (
              <GlassPanel
                key={exp.id}
                plane={1}
                radius="card"
                className="flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--accent-secondary)] tabular-nums">
                      {exp.categoryAccountCode}
                    </span>
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">
                      {exp.description}
                    </span>
                    <StatusPill
                      variant={isDeductible ? "available" : "warning"}
                      size="sm"
                    >
                      {isDeductible
                        ? esMxMessages.finance.expenses.deductible
                        : esMxMessages.finance.expenses.nonDeductible}
                    </StatusPill>
                    {exp.hasCfdi ? (
                      <Badge variant="occupied" size="sm">
                        CFDI adjunto
                      </Badge>
                    ) : null}
                  </div>

                  <p className="text-xs text-[var(--ink-secondary)]">
                    {catMeta ? catMeta.satName : exp.categoryAccountCode} ·{" "}
                    {PAID_BY_LABELS[exp.paidBy]}
                    {exp.employeeName ? ` (${exp.employeeName})` : ""}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
                    <span>
                      Fecha: {formatDate(exp.expenseDateIso, { timeZone })}
                    </span>
                    {exp.supplierName ? (
                      <span>
                        Proveedor: {exp.supplierName}
                        {exp.supplierRfc ? ` (${exp.supplierRfc})` : ""}
                      </span>
                    ) : exp.supplierRfc ? (
                      <span>RFC: {exp.supplierRfc}</span>
                    ) : null}
                    {exp.moveNumber ? (
                      <span className="font-mono text-[var(--ink-secondary)]">
                        Póliza: {exp.moveNumber}
                      </span>
                    ) : null}
                    {exp.cfdiUuid ? (
                      <span className="font-mono">UUID: {exp.cfdiUuid}</span>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-start sm:items-end">
                  <p className="tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
                    {formatCurrency(exp.amountTotalCents)}
                  </p>
                  <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                    Sub: {formatCurrency(exp.amountUntaxedCents)} · IVA:{" "}
                    {formatCurrency(exp.taxCents)}
                  </p>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </div>
  );
}
