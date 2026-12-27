"use client";

import { useState } from "react";
import { Receipt } from "lucide-react";
import type { ExpensePaidBy } from "@dolphin/db";
import { formatCurrency, formatDate } from "@dolphin/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
} from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import { EXPENSE_CATEGORY_BY_CODE, type ExpenseCategoryCode } from "@/schemas/finance";
import type { ExpenseClaimDto } from "./types";

const PAID_BY_LABELS: Record<ExpensePaidBy, string> = {
  COMPANY_CASH_DRAWER: esMxMessages.finance.expenses.sources.cashDrawer,
  COMPANY_BANK: esMxMessages.finance.expenses.sources.bank,
  EMPLOYEE_REIMBURSE: esMxMessages.finance.expenses.sources.reimburse,
};

/** From this many expenses on, searching is faster than reading the list. */
const SEARCH_FROM = 10;

function categoryName(expense: ExpenseClaimDto): string {
  const code = expense.categoryAccountCode as ExpenseCategoryCode;
  return EXPENSE_CATEGORY_BY_CODE[code]?.label ?? "Otro gasto";
}

export function FinanceExpensesTab({
  expenses,
  timeZone,
}: {
  expenses: ExpenseClaimDto[];
  timeZone: string;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<ExpenseClaimDto | null>(null);
  const needle = search.trim().toLowerCase();
  const visible = expenses.filter((expense) =>
    [
      expense.description,
      expense.supplierName,
      expense.supplierRfc,
      expense.moveNumber,
      categoryName(expense),
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );

  if (expenses.length === 0) {
    return (
      <EmptyState
        icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
        title="Aún no hay gastos"
        description="Anota lo que pagas, como gas, limpieza o reparaciones, para saber cuánto te queda."
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {expenses.length >= SEARCH_FROM ? (
        <ListToolbar search={{ value: search, label: "Buscar gasto", onChange: setSearch }} />
      ) : null}
      <RowList label={esMxMessages.finance.expenses.title}>
        {visible.map((expense) => (
          <RowButton
            key={expense.id}
            gridClassName="md:grid-cols-[minmax(0,1fr)_9rem_1rem]"
            title={expense.description}
            subtitle={
              <span className="tabular-nums">
                {formatDate(expense.expenseDateIso, { timeZone, day: "numeric", month: "short" })} ·{" "}
                {categoryName(expense)}
              </span>
            }
            onOpen={() => setOpen(expense)}
          >
            <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
              {formatCurrency(expense.amountTotalCents)}
            </span>
          </RowButton>
        ))}
      </RowList>
      <ExpenseDialog expense={open} timeZone={timeZone} onClose={() => setOpen(null)} />
    </div>
  );
}

function ExpenseDialog({
  expense,
  timeZone,
  onClose,
}: {
  expense: ExpenseClaimDto | null;
  timeZone: string;
  onClose: () => void;
}) {
  if (!expense) return null;
  const facts = [
    { label: "Tipo", value: categoryName(expense) },
    {
      label: "Se pagó con",
      value: expense.employeeName
        ? `${PAID_BY_LABELS[expense.paidBy]} (${expense.employeeName})`
        : PAID_BY_LABELS[expense.paidBy],
    },
    { label: "Sin IVA", value: formatCurrency(expense.amountUntaxedCents) },
    { label: "IVA", value: expense.taxCents > 0 ? formatCurrency(expense.taxCents) : null },
    { label: "Proveedor", value: expense.supplierName },
    { label: "RFC del proveedor", value: expense.supplierRfc },
    { label: "Folio de la factura", value: expense.cfdiUuid },
    { label: "Póliza", value: expense.moveNumber },
  ].filter((fact) => fact.value);

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{expense.description}</DialogTitle>
          <DialogDescription className="tabular-nums">
            {formatCurrency(expense.amountTotalCents)} el{" "}
            {formatDate(expense.expenseDateIso, { timeZone, day: "numeric", month: "long" })}
          </DialogDescription>
        </DialogHeader>
        <dl className="mt-4 divide-y divide-[var(--border-subtle)] text-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="flex justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-[var(--ink-secondary)]">{fact.label}</dt>
              <dd className="tabular-nums min-w-0 break-words text-right font-medium text-[var(--ink-primary)]">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
