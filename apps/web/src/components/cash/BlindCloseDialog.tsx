"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  GlassPanel,
  Input,
  StatusPill,
  Textarea,
  toast,
} from "@dolphin/ui";
import { closeCashSessionAction } from "@/actions/cash";
import { esMxMessages } from "@/lib/i18n";
import {
  createEmptyDenominationCounts,
  type DenominationCounts,
} from "@/schemas/cash";
import { DenominationCounter } from "./DenominationCounter";
import type {
  ActiveCashSessionItem,
  ClosedSessionReportPayload,
  DraftOrderBlocker,
} from "./types";

export interface BlindCloseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: ActiveCashSessionItem;
  maxClosingDiffCents: number;
  isManager: boolean;
}

export function BlindCloseDialog({
  open,
  onOpenChange,
  session,
  maxClosingDiffCents,
  isManager,
}: BlindCloseDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [countedCents, setCountedCents] = useState(0);
  const [counts, setCounts] = useState<DenominationCounts>(() =>
    createEmptyDenominationCounts(),
  );
  const [closingNotes, setClosingNotes] = useState("");
  const [showExpectedManager, setShowExpectedManager] = useState(false);
  const [needsManagerPin, setNeedsManagerPin] = useState(false);
  const [managerPin, setManagerPin] = useState("");
  const [draftBlockers, setDraftBlockers] = useState<DraftOrderBlocker[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ClosedSessionReportPayload | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setCountedCents(0);
      setCounts(createEmptyDenominationCounts());
      setClosingNotes("");
      setShowExpectedManager(false);
      setNeedsManagerPin(false);
      setManagerPin("");
      setDraftBlockers([]);
      setError(null);
      setReport(null);
    }
    onOpenChange(nextOpen);
  }

  function handleSubmit() {
    setError(null);
    setDraftBlockers([]);

    startTransition(async () => {
      const hasAnyCount = Object.values(counts).some((q) => q > 0);
      const res = await closeCashSessionAction({
        sessionId: session.id,
        closingCashCents: countedCents,
        closingNotes: closingNotes.trim(),
        denominationCounts: hasAnyCount ? counts : undefined,
        managerPin: managerPin.trim() || undefined,
      });

      if (!res.ok) {
        if (res.code === "DRAFT_ORDERS_OPEN" && res.draftOrders) {
          setDraftBlockers(res.draftOrders);
        }
        if (res.code === "MANAGER_PIN_REQUIRED") {
          setNeedsManagerPin(true);
        }
        setError(res.error);
        return;
      }

      setReport(res.data);
      toast.success(`Corte de caja ${res.data.code} cerrado correctamente`);
      router.refresh();
    });
  }

  const liveManagerSummary = session.managerLiveSummary;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {report
              ? `Corte de caja ${report.code} completado`
              : esMxMessages.cash.session.blindCount}
          </DialogTitle>
          <DialogDescription>
            {session.terminalName} · Turno {session.code} · Límite de tolerancia{" "}
            {formatCentsToMxn(maxClosingDiffCents)}
          </DialogDescription>
        </DialogHeader>

        {report ? (
          <div className="mt-4 flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <GlassPanel plane={1} radius="card" className="p-3.5">
                <p className="text-xs text-[var(--ink-secondary)]">
                  {esMxMessages.cash.reconciliation.expectedCash}
                </p>
                <p className="tabular-nums mt-1 text-lg font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(report.summary.expectedCashCents)}
                </p>
              </GlassPanel>
              <GlassPanel plane={1} radius="card" className="p-3.5">
                <p className="text-xs text-[var(--ink-secondary)]">
                  {esMxMessages.cash.reconciliation.countedCash}
                </p>
                <p className="tabular-nums mt-1 text-lg font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(report.closingCashCents)}
                </p>
              </GlassPanel>
              <GlassPanel plane={1} radius="card" className="p-3.5">
                <p className="text-xs text-[var(--ink-secondary)]">
                  {esMxMessages.cash.variance.difference}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <StatusPill
                    variant={
                      report.differenceCents === 0
                        ? "available"
                        : report.differenceCents > 0
                          ? "occupied"
                          : "danger"
                    }
                  >
                    {formatCentsToMxn(report.differenceCents, {
                      showPlusSign: true,
                    })}{" "}
                    ({report.discrepancyLabel})
                  </StatusPill>
                </div>
              </GlassPanel>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { label: "Efectivo", val: report.summary.cashCents },
                { label: "Tarjeta", val: report.summary.cardCents },
                { label: "Transferencia", val: report.summary.transferCents },
                { label: "Mercado Pago", val: report.summary.walletMpCents },
                {
                  label: "Apps prepago",
                  val: report.summary.deliveryPlatformPrepaidCents,
                },
                {
                  label: "Apps efectivo",
                  val: report.summary.deliveryPlatformCashCents,
                },
              ].map((b) => (
                <div
                  key={b.label}
                  className="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-3 py-2 text-xs"
                >
                  <span className="text-[var(--ink-secondary)]">{b.label}</span>
                  <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                    {formatCentsToMxn(b.val)}
                  </span>
                </div>
              ))}
            </div>

            <pre className="max-h-60 overflow-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-4 font-mono text-xs leading-relaxed text-[var(--ink-primary)]">
              {report.ticketText}
            </pre>

            <DialogFooter>
              <Button asChild variant="glass">
                <Link href="/app/impresoras">
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>Impresiones</span>
                </Link>
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => handleOpenChange(false)}
              >
                <span>{esMxMessages.common.close}</span>
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {isManager && liveManagerSummary ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <ShieldCheck
                    className="h-4 w-4 text-[var(--accent-secondary)]"
                    aria-hidden="true"
                  />
                  <span>Modo gerente:</span>
                  {showExpectedManager ? (
                    <Badge variant="occupied" size="sm">
                      Esperado: {formatCentsToMxn(liveManagerSummary.expectedCashCents)}
                    </Badge>
                  ) : (
                    <span>Cuenta el efectivo antes de ver el esperado</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => setShowExpectedManager((v) => !v)}
                >
                  {showExpectedManager ? (
                    <>
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      <span>Ocultar esperado</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>Mostrar esperado</span>
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <GlassPanel plane={1} radius="card" className="px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
                Cuenta primero el efectivo físico en caja. El esperado y la diferencia se revelan al cerrar la caja.
              </GlassPanel>
            )}

            <DenominationCounter
              valueCents={countedCents}
              counts={counts}
              disabled={isPending}
              label={esMxMessages.cash.reconciliation.countedCash}
              onChange={({ totalCents, counts: nextCounts }) => {
                setCountedCents(totalCents);
                setCounts(nextCounts);
                if (error) setError(null);
              }}
            />

            <FormField
              label={esMxMessages.cash.variance.explanation}
              htmlFor="closing-notes"
            >
              <Textarea
                id="closing-notes"
                rows={2}
                value={closingNotes}
                disabled={isPending}
                onChange={(e) => setClosingNotes(e.target.value)}
                placeholder={esMxMessages.cash.variance.explanationPlaceholder}
              />
            </FormField>

            {needsManagerPin && !isManager ? (
              <GlassPanel
                plane={1}
                radius="card"
                className="flex flex-col gap-2 border-[var(--status-warning)] bg-[var(--status-warning-soft)] p-3.5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                  <Lock className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
                  <span>Autorización de gerente requerida</span>
                </div>
                <FormField
                  label="PIN de gerente (4–6 dígitos)"
                  htmlFor="manager-override-pin"
                  required
                >
                  <Input
                    id="manager-override-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={managerPin}
                    disabled={isPending}
                    onChange={(e) =>
                      setManagerPin(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="••••"
                  />
                </FormField>
              </GlassPanel>
            ) : null}

            {draftBlockers.length > 0 ? (
              <GlassPanel
                plane={1}
                radius="card"
                className="flex flex-col gap-2 bg-[var(--status-warning-soft)] p-3.5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                  <AlertTriangle
                    className="h-4 w-4 text-[var(--status-warning)]"
                    aria-hidden="true"
                  />
                  <span>Cobra estas cuentas antes de cerrar la caja</span>
                </div>
                <ul className="flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                  {draftBlockers.map((ord) => (
                    <li
                      key={ord.id}
                      className="flex items-center justify-between"
                    >
                      <span>
                        {ord.orderNumber}
                        {ord.tableName ? ` · ${ord.tableName}` : ""}
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                        {formatCentsToMxn(ord.totalCents)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="pt-1">
                  <Button asChild variant="glass" size="sm">
                    <Link href="/pos">Ir a Vender</Link>
                  </Button>
                </div>
              </GlassPanel>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-danger-soft)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
              >
                {error}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="glass"
                disabled={isPending}
                onClick={() => handleOpenChange(false)}
              >
                {esMxMessages.common.cancel}
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={isPending}
                onClick={handleSubmit}
              >
                <span>{esMxMessages.cash.session.confirmClose}</span>
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
