"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { formatCurrency, formatDate, formatDateTime } from "@dolphin/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
} from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import { JOURNAL_FILTER_CODES } from "@/schemas/finance";
import type { AccountMoveDto, LedgerAccountSummaryDto } from "./types";

const JOURNAL_LABELS: Record<(typeof JOURNAL_FILTER_CODES)[number], string> = {
  ALL: "Todas",
  VENT: "Ventas",
  COMP: "Compras y gastos",
  CAJA: "Caja",
  BANC: "Bancos",
};

const { journal } = esMxMessages.finance;

/** The books, for the accountant: entries and balances with their official account numbers. */
export function FinanceAccountingTab({
  moves,
  accounts,
  timeZone,
}: {
  moves: AccountMoveDto[];
  accounts: LedgerAccountSummaryDto[];
  timeZone: string;
}) {
  const [journalCode, setJournalCode] = useState("ALL");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<AccountMoveDto | null>(null);
  const needle = search.trim().toLowerCase();

  const visible = moves.filter(
    (move) =>
      (journalCode === "ALL" || move.journalCode === journalCode) &&
      [
        move.moveNumber,
        move.ref,
        move.notes,
        ...move.lines.flatMap((line) => [line.accountCode, line.accountName, line.label]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  );
  const usedAccounts = accounts.filter(
    (account) => account.periodDebitCents !== 0 || account.periodCreditCents !== 0,
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-[var(--ink-secondary)]">
        Dolphin lleva estas cuentas solo. Son para tu contador; tú no tienes que hacer nada aquí.
      </p>

      {moves.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title="Todavía no hay nada"
          description="Aparecen solas al cerrar la caja y al registrar un gasto."
        />
      ) : (
        <>
          <ListToolbar
            search={{ value: search, label: "Buscar póliza o cuenta", onChange: setSearch }}
            filters={[
              {
                id: "journal",
                label: "Mostrar",
                value: journalCode,
                defaultValue: "ALL",
                options: JOURNAL_FILTER_CODES.map((code) => ({
                  value: code,
                  label: JOURNAL_LABELS[code],
                })),
                onChange: setJournalCode,
              },
            ]}
          />
          <RowList label="Pólizas">
            {visible.map((move) => (
              <RowButton
                key={move.id}
                gridClassName="md:grid-cols-[minmax(0,1fr)_9rem_1rem]"
                title={move.notes ?? move.journalName}
                subtitle={
                  <span className="tabular-nums">
                    {formatDate(move.dateIso, { timeZone, day: "numeric", month: "short" })} ·{" "}
                    {move.moveNumber}
                    {move.isBalanced ? "" : ` · ${journal.unbalanced}`}
                  </span>
                }
                onOpen={() => setOpen(move)}
              >
                <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                  {formatCurrency(move.totalDebitCents)}
                </span>
              </RowButton>
            ))}
          </RowList>
        </>
      )}

      <MoreOptions title="Saldos por cuenta" hint="De las fechas elegidas en Resumen">
        {usedAccounts.length === 0 ? (
          <p className="text-sm text-[var(--ink-secondary)]">Sin movimientos en estas fechas.</p>
        ) : (
          <EntriesTable
            label="Saldos por cuenta"
            rows={usedAccounts.map((account) => ({
              id: account.id,
              code: account.code,
              name: account.name,
              debitCents: account.periodDebitCents,
              creditCents: account.periodCreditCents,
            }))}
          />
        )}
      </MoreOptions>

      {open ? (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{open.notes ?? open.journalName}</DialogTitle>
              <DialogDescription className="tabular-nums">
                {[open.moveNumber, formatDateTime(open.dateIso, { timeZone }), open.ref]
                  .filter(Boolean)
                  .join(" · ")}
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              <EntriesTable
                label="Movimientos de la póliza"
                rows={open.lines.map((line) => ({
                  id: line.id,
                  code: line.accountCode,
                  name: line.accountName,
                  debitCents: line.debitCents,
                  creditCents: line.creditCents,
                }))}
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function EntriesTable({
  label,
  rows,
}: {
  label: string;
  rows: Array<{ id: string; code: string; name: string; debitCents: number; creditCents: number }>;
}) {
  const sum = (field: "debitCents" | "creditCents") =>
    formatCurrency(rows.reduce((total, row) => total + row[field], 0));
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="spatial-focus-ring overflow-x-auto"
    >
      <table className="tabular-nums w-full text-left text-sm text-[var(--ink-primary)]">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[var(--ink-secondary)]">
            <th className="py-2 pr-3 font-medium">Cuenta</th>
            <th className="py-2 pr-3 text-right font-medium">{journal.debit}</th>
            <th className="py-2 text-right font-medium">{journal.credit}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="py-2 pr-3">
                <span className="text-[var(--ink-secondary)]">{row.code}</span> {row.name}
              </td>
              <td className="py-2 pr-3 text-right">
                {row.debitCents > 0 ? formatCurrency(row.debitCents) : ""}
              </td>
              <td className="py-2 text-right">
                {row.creditCents > 0 ? formatCurrency(row.creditCents) : ""}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-[var(--border-subtle)] font-semibold">
            <td className="py-2 pr-3">Total</td>
            <td className="py-2 pr-3 text-right">{sum("debitCents")}</td>
            <td className="py-2 text-right">{sum("creditCents")}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
