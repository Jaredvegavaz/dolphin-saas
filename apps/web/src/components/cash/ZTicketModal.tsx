"use client";

import { useTransition } from "react";
import { Printer } from "lucide-react";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  GlassPanel,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { reprintShiftZTicketAction } from "@/actions/cash";
import { esMxMessages } from "@/lib/i18n";
import type { ClosedCashSessionItem } from "./types";

export interface ZTicketModalProps {
  session: ClosedCashSessionItem | null;
  timeZone: string;
  onClose: () => void;
}

export function ZTicketModal({ session, timeZone, onClose }: ZTicketModalProps) {
  const [isPending, startTransition] = useTransition();

  function handleReprint() {
    if (!session) return;
    startTransition(async () => {
      const res = await reprintShiftZTicketAction({ sessionId: session.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Corte de caja enviado a imprimir");
    });
  }

  return (
    <Dialog open={session !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {session ? `Corte de caja · ${session.code}` : "Corte de caja"}
          </DialogTitle>
          <DialogDescription>
            {session
              ? `${session.terminalName} · Cerrado ${formatDateInTimezone(session.closedAt, timeZone, { dateStyle: "medium", timeStyle: "short" })}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        {session ? (
          <div className="mt-4 flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <GlassPanel plane={1} radius="card" className="p-3">
                <p className="text-xs text-[var(--ink-secondary)]">Esperado</p>
                <p className="tabular-nums mt-1 text-base font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(session.expectedCashCents)}
                </p>
              </GlassPanel>
              <GlassPanel plane={1} radius="card" className="p-3">
                <p className="text-xs text-[var(--ink-secondary)]">Contado</p>
                <p className="tabular-nums mt-1 text-base font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(session.closingCashCents)}
                </p>
              </GlassPanel>
              <GlassPanel plane={1} radius="card" className="p-3">
                <p className="text-xs text-[var(--ink-secondary)]">Diferencia</p>
                <div className="mt-1">
                  <StatusPill
                    variant={
                      session.closingDiffCents === 0
                        ? "available"
                        : session.closingDiffCents > 0
                          ? "occupied"
                          : "danger"
                    }
                  >
                    {formatCentsToMxn(session.closingDiffCents, {
                      showPlusSign: true,
                    })}
                  </StatusPill>
                </div>
              </GlassPanel>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { label: "Efectivo", val: session.summary.cashCents },
                { label: "Tarjeta", val: session.summary.cardCents },
                { label: "Transferencia", val: session.summary.transferCents },
                { label: "Mercado Pago", val: session.summary.walletMpCents },
                {
                  label: "Apps prepago",
                  val: session.summary.deliveryPlatformPrepaidCents,
                },
                {
                  label: "Apps efectivo",
                  val: session.summary.deliveryPlatformCashCents,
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

            {session.ticketText ? (
              <pre className="max-h-60 overflow-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-4 font-mono text-xs leading-relaxed text-[var(--ink-primary)]">
                {session.ticketText}
              </pre>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="glass"
                loading={isPending}
                onClick={handleReprint}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Reimprimir corte de caja</span>
              </Button>
              <Button type="button" variant="primary" onClick={onClose}>
                <span>{esMxMessages.common.close}</span>
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
