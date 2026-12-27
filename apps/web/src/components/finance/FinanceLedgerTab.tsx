"use client";

import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Search, Sparkles } from "lucide-react";
import { formatCurrency, formatDateTime, formatNumber } from "@dolphin/i18n";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  StatusPill,
  toast,
  type PillBarItem,
} from "@dolphin/ui";
import { postShiftToLedgerAction } from "@/actions/finance-shift-posting";
import { esMxMessages } from "@/lib/i18n";
import type { JournalFilterCode } from "@/schemas/finance";
import type { AccountMoveDto, PendingPosShiftDto } from "./types";

interface FinanceLedgerTabProps {
  moves: AccountMoveDto[];
  pendingShifts: PendingPosShiftDto[];
  timeZone: string;
  onShiftPosted: (
    postedSessionIds: string[],
    createdMoves: AccountMoveDto[],
  ) => void;
}

const JOURNAL_LABELS: Record<JournalFilterCode, string> = {
  ALL: "Todas",
  VENT: "VENT · Ventas",
  COMP: "COMP · Compras",
  CAJA: "CAJA · Caja",
  BANC: "BANC · Bancos",
};

export function FinanceLedgerTab({
  moves,
  pendingShifts,
  timeZone,
  onShiftPosted,
}: FinanceLedgerTabProps) {
  const [journalFilter, setJournalFilter] = useState<JournalFilterCode>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [postingShiftId, setPostingShiftId] = useState<string | null>(null);

  const journalItems: PillBarItem[] = useMemo(() => {
    const counts: Record<JournalFilterCode, number> = {
      ALL: moves.length,
      VENT: 0,
      COMP: 0,
      CAJA: 0,
      BANC: 0,
    };
    for (const m of moves) {
      if (
        m.journalCode === "VENT" ||
        m.journalCode === "COMP" ||
        m.journalCode === "CAJA" ||
        m.journalCode === "BANC"
      ) {
        counts[m.journalCode] += 1;
      }
    }
    return (["ALL", "VENT", "COMP", "CAJA", "BANC"] as const).map((code) => ({
      id: code,
      label: JOURNAL_LABELS[code],
      count: counts[code],
    }));
  }, [moves]);

  const filteredMoves = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return moves.filter((move) => {
      if (journalFilter !== "ALL" && move.journalCode !== journalFilter) {
        return false;
      }
      if (!needle) return true;
      return (
        move.moveNumber.toLowerCase().includes(needle) ||
        (move.ref?.toLowerCase().includes(needle) ?? false) ||
        (move.notes?.toLowerCase().includes(needle) ?? false) ||
        move.lines.some(
          (l) =>
            l.accountCode.toLowerCase().includes(needle) ||
            l.accountName.toLowerCase().includes(needle) ||
            l.label.toLowerCase().includes(needle),
        )
      );
    });
  }, [journalFilter, moves, searchQuery]);

  async function handlePostPending(sessionId?: string) {
    setPostingShiftId(sessionId ?? "__ALL__");
    try {
      const res = await postShiftToLedgerAction(
        sessionId ? { sessionId } : {},
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Cortes contabilizados: ${res.data.postedSessionIds.length}. Pólizas creadas: ${res.data.createdMoves.length}.`,
      );
      onShiftPosted(res.data.postedSessionIds, res.data.createdMoves);
    } finally {
      setPostingShiftId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {pendingShifts.length > 0 ? (
        <GlassPanel
          plane={1}
          radius="card"
          className="flex flex-col gap-3 border-[var(--accent-secondary)]/25 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 text-[var(--accent-secondary)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                  Cortes de caja cerrados sin contabilizar
                </h2>
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                Genera automáticamente pólizas de ventas (401.01.01 + IVA 208.01.01), cobro en caja/bancos y diferencia de efectivo.
              </p>
            </div>
            <Button
              variant="primary"
              size="md"
              loading={postingShiftId === "__ALL__"}
              disabled={postingShiftId !== null}
              onClick={() => handlePostPending()}
            >
              Contabilizar corte de caja pendiente
            </Button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {pendingShifts.map((shift) => (
              <GlassPanel
                key={shift.id}
                plane={2}
                radius="card"
                className="flex items-center justify-between gap-3 p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-sm font-semibold text-[var(--ink-primary)] tabular-nums">
                    {shift.code}
                  </p>
                  <p className="truncate text-xs text-[var(--ink-secondary)]">
                    {shift.terminalName} · {formatNumber(shift.ordersCount)}{" "}
                    tickets · {formatCurrency(shift.totalSalesCents)}
                  </p>
                  {shift.closedAtIso ? (
                    <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                      Cierre: {formatDateTime(shift.closedAtIso, { timeZone })}
                    </p>
                  ) : null}
                </div>
                <Button
                  variant="brand"
                  size="sm"
                  loading={postingShiftId === shift.id}
                  disabled={postingShiftId !== null}
                  onClick={() => handlePostPending(shift.id)}
                >
                  Contabilizar
                </Button>
              </GlassPanel>
            ))}
          </div>
        </GlassPanel>
      ) : (
        <GlassPanel
          plane={1}
          radius="card"
          className="flex items-center gap-3 p-3.5 text-sm text-[var(--ink-secondary)]"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[var(--status-available)]"
            aria-hidden="true"
          />
          <span>
            Todos los cortes de caja cerrados en esta sucursal están contabilizados en pólizas SAT.
          </span>
        </GlassPanel>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillBar
          items={journalItems}
          value={journalFilter}
          onValueChange={(val) => setJournalFilter(val as JournalFilterCode)}
          ariaLabel="Filtrar pólizas por diario SAT"
        />

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar póliza, cuenta o referencia..."
            className="pl-10"
            aria-label="Buscar póliza contable"
          />
        </div>
      </div>

      {filteredMoves.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="Sin pólizas contables"
          description="No hay pólizas registradas con el filtro actual. Registra un gasto o contabiliza un corte de caja."
        />
      ) : (
        <div className="flex flex-col gap-3.5">
          {filteredMoves.map((move) => (
            <GlassPanel
              key={move.id}
              plane={1}
              radius="card"
              className="flex flex-col gap-3 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-[var(--ink-primary)] tabular-nums">
                      {move.moveNumber}
                    </span>
                    <Badge variant="occupied" size="sm">
                      {move.journalCode}
                    </Badge>
                    <StatusPill
                      variant={move.isBalanced ? "available" : "danger"}
                      size="sm"
                    >
                      {move.isBalanced
                        ? esMxMessages.finance.journal.balanced
                        : esMxMessages.finance.journal.unbalanced}
                    </StatusPill>
                  </div>
                  <p className="text-sm text-[var(--ink-primary)]">
                    {move.notes ?? move.journalName}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {formatDateTime(move.dateIso, { timeZone })}
                    {move.ref ? ` · Ref: ${move.ref}` : ""}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-[var(--ink-secondary)]">Total póliza</p>
                  <p className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
                    {formatCurrency(move.totalDebitCents)}
                  </p>
                </div>
              </div>

              <div role="region" aria-label="Movimientos de la póliza" tabIndex={0} className="spatial-focus-ring overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--ink-secondary)]">
                      <th className="py-1.5 pr-3 font-medium">Cuenta SAT</th>
                      <th className="py-1.5 pr-3 font-medium">Nombre</th>
                      <th className="py-1.5 pr-3 font-medium">Concepto</th>
                      <th className="py-1.5 pr-3 text-right font-medium">
                        {esMxMessages.finance.journal.debit}
                      </th>
                      <th className="py-1.5 text-right font-medium">
                        {esMxMessages.finance.journal.credit}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {move.lines.map((line) => (
                      <tr key={line.id} className="text-[var(--ink-primary)]">
                        <td className="py-1.5 pr-3 font-mono font-medium text-[var(--accent-secondary)] tabular-nums">
                          {line.accountCode}
                        </td>
                        <td className="py-1.5 pr-3">{line.accountName}</td>
                        <td className="py-1.5 pr-3 text-[var(--ink-secondary)]">
                          {line.label}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {line.debitCents > 0
                            ? formatCurrency(line.debitCents)
                            : "—"}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">
                          {line.creditCents > 0
                            ? formatCurrency(line.creditCents)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[var(--border-subtle)] font-semibold text-[var(--ink-primary)]">
                      <td colSpan={3} className="py-1.5 pr-3 text-right">
                        Sumas iguales
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">
                        {formatCurrency(move.totalDebitCents)}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {formatCurrency(move.totalCreditCents)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
    </div>
  );
}
