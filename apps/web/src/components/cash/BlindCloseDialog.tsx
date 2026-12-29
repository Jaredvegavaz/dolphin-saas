"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Textarea,
} from "@dolphin/ui";
import { closeCashSessionAction } from "@/actions/cash";
import { getOrderTitleWithFolio } from "@/components/pos/order-title";
import { parsePesosInputToCents } from "@/components/pos/types";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { useOfflineSales } from "@/lib/offline/register-sales";
import { useActionTransition } from "@/lib/use-action-transition";
import { CashAmountField, type CashAmount } from "./CashAmountField";
import { ShiftReport } from "./ShiftReport";
import { useReprintShift } from "./useReprintShift";
import type { ActiveCashSessionItem, ClosedSessionReportPayload, DraftOrderBlocker } from "./types";

const { session: copy } = esMxMessages.cash;

interface BlindCloseDialogProps {
  session: ActiveCashSessionItem;
  isManager: boolean;
  onClose: () => void;
}

/** Count first, see the result after: the person counting is not told what there should be. */
export function BlindCloseDialog({ session, isManager, onClose }: BlindCloseDialogProps) {
  const [report, setReport] = useState<ClosedSessionReportPayload | null>(null);
  const { isPrinting, reprint } = useReprintShift();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{report ? "Caja cerrada" : copy.closeShift}</DialogTitle>
          <DialogDescription>
            {report
              ? session.terminalName
              : "Cuenta el efectivo que hay. Al cerrar te decimos si cuadra."}
          </DialogDescription>
        </DialogHeader>
        {report ? (
          <div className="mt-4">
            <ShiftReport
              expectedCashCents={report.summary.expectedCashCents}
              countedCashCents={report.closingCashCents}
              differenceCents={report.differenceCents}
              summary={report.summary}
              terminalReportCents={report.terminalReportCents}
              ticketText={report.ticketText}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="glass"
                loading={isPrinting}
                onClick={() => reprint(report.sessionId)}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.common.print}</span>
              </Button>
              <Button type="button" variant="primary" onClick={onClose}>
                Listo
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <CloseForm
            session={session}
            isManager={isManager}
            onCancel={onClose}
            onClosed={setReport}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CloseForm({
  session,
  isManager,
  onCancel,
  onClosed,
}: {
  session: ActiveCashSessionItem;
  isManager: boolean;
  onCancel: () => void;
  onClosed: (report: ClosedSessionReportPayload) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [amount, setAmount] = useState<CashAmount>({ totalCents: null, counts: null });
  const [notes, setNotes] = useState("");
  const [terminalRaw, setTerminalRaw] = useState("");
  const [showsExpected, setShowsExpected] = useState(false);
  const [needsManagerPin, setNeedsManagerPin] = useState(false);
  const [managerPin, setManagerPin] = useState("");
  const [unpaid, setUnpaid] = useState<DraftOrderBlocker[]>([]);
  const [error, setError] = useState<string | null>(null);
  const savedSales = useOfflineSales();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const { totalCents, counts } = amount;
    if (totalCents === null) {
      setError("Escribe cuánto dinero contaste. Si no hay nada, pon 0.");
      return;
    }
    if (terminalRaw.trim() && !/^\$?[\d,]+(\.\d{1,2})?$/.test(terminalRaw.trim())) {
      setError("Escribe el total de la terminal solo con números, o déjalo vacío.");
      return;
    }
    setError(null);
    setUnpaid([]);
    startTransition(async () => {
      const result = await closeCashSessionAction({
        sessionId: session.id,
        closingCashCents: totalCents,
        closingNotes: notes.trim(),
        denominationCounts: counts ?? undefined,
        terminalReportCents: terminalRaw.trim() ? parsePesosInputToCents(terminalRaw) : null,
        managerPin: managerPin.trim() || undefined,
      });
      if (!result.ok) {
        setUnpaid(result.draftOrders ?? []);
        if (result.code === "MANAGER_PIN_REQUIRED") setNeedsManagerPin(true);
        setError(result.error);
        return;
      }
      onClosed(result.data);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      <CashAmountField
        label="¿Cuánto efectivo hay en la caja?"
        value={amount}
        disabled={isPending}
        onChange={(next) => {
          setAmount(next);
          setError(null);
        }}
      />

      {isManager && session.managerLiveSummary ? (
        <Button
          type="button"
          variant="ghost"
          className="tabular-nums -mt-3 -ml-3 self-start"
          onClick={() => setShowsExpected((shown) => !shown)}
        >
          {showsExpected
            ? `Debe haber ${formatCentsToMxn(session.managerLiveSummary.expectedCashCents)}`
            : "Ver cuánto debe haber"}
        </Button>
      ) : null}

      {needsManagerPin && !isManager ? (
        <FormField label="PIN de gerente" htmlFor="manager-override-pin" required>
          <Input
            id="manager-override-pin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={managerPin}
            disabled={isPending}
            onChange={(event) => setManagerPin(event.target.value.replace(/\D/g, ""))}
          />
        </FormField>
      ) : null}

      <FormField
        label="¿Cuánto dice el corte de tu terminal de tarjetas?"
        htmlFor="terminal-report"
        hint="Opcional. Haz el corte en la terminal y Dolphin te dice si cuadra."
      >
        <Input
          id="terminal-report"
          inputMode="decimal"
          placeholder="0.00"
          className="tabular-nums"
          value={terminalRaw}
          disabled={isPending}
          onChange={(event) => setTerminalRaw(event.target.value)}
        />
      </FormField>

      <MoreOptions title="Agregar una nota" hint="Por ejemplo, por qué falta o sobra dinero">
        <FormField label="Nota del corte" htmlFor="closing-notes">
          <Textarea
            id="closing-notes"
            rows={2}
            value={notes}
            disabled={isPending}
            onChange={(event) => setNotes(event.target.value)}
          />
        </FormField>
      </MoreOptions>

      {savedSales.length > 0 ? (
        <p className="rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]">
          {savedSales.length === 1
            ? "Falta registrar 1 cobro hecho sin internet en este equipo."
            : `Faltan registrar ${savedSales.length} cobros hechos sin internet en este equipo.`}{" "}
          Abre Vender antes de cerrar; si no, el corte no los cuenta.
        </p>
      ) : null}
      <FormError message={error} />
      {unpaid.length > 0 ? (
        <div className="flex flex-col gap-2">
          <ul className="divide-y divide-[var(--border-subtle)] text-sm text-[var(--ink-primary)]">
            {unpaid.map((order) => (
              <li key={order.id} className="flex justify-between gap-4 py-2">
                <span>{getOrderTitleWithFolio(order)}</span>
                <span className="tabular-nums font-medium">
                  {formatCentsToMxn(order.totalCents)}
                </span>
              </li>
            ))}
          </ul>
          <Button asChild variant="brand" className="self-start">
            <Link href="/app/pedidos">Ir a cobrarlas</Link>
          </Button>
        </div>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="ghost" disabled={isPending} onClick={onCancel}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={isPending}>
          {copy.closeShift}
        </Button>
      </DialogFooter>
    </form>
  );
}
