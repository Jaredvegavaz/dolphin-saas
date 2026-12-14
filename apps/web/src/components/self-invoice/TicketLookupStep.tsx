"use client";

import type { FormEvent } from "react";
import { LockKeyhole, QrCode, Search } from "lucide-react";
import { Button, FormField, GlassPanel, Input } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";

export interface TicketLookupStepProps {
  ticketCode: string;
  pinCode: string;
  totalPesos: string;
  onTicketCodeChange: (value: string) => void;
  onPinCodeChange: (value: string) => void;
  onTotalPesosChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  isSubmitting: boolean;
  errorMessage: string | null;
  fieldErrors: Record<string, string>;
  hasQrPrefill: boolean;
}

export function TicketLookupStep({
  ticketCode,
  pinCode,
  totalPesos,
  onTicketCodeChange,
  onPinCodeChange,
  onTotalPesosChange,
  onSubmit,
  isSubmitting,
  errorMessage,
  fieldErrors,
  hasQrPrefill,
}: TicketLookupStepProps) {
  const copy = esMxMessages.selfInvoice.lookup;

  return (
    <GlassPanel plane={2} radius="sheet" className="p-6 sm:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-[var(--ink-primary)]">
            {copy.prompt}
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Por seguridad fiscal validamos el código, PIN y monto total exacto
            impresos en tu recibo de consumo.
          </p>
        </div>
        {hasQrPrefill ? (
          <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--accent-secondary-soft)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)]">
            <QrCode className="h-4 w-4 text-[var(--accent-secondary)]" strokeWidth={1.5} aria-hidden="true" />
            <span>Ticket detectado desde QR</span>
          </div>
        ) : null}
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField
            label={copy.ticketCode}
            required
            error={fieldErrors.ticketCode}
            hint="Tal como aparece en tu ticket (ej. CM001)"
          >
            <Input
              name="ticketCode"
              value={ticketCode}
              onChange={(e) => onTicketCodeChange(e.target.value.toUpperCase())}
              placeholder={copy.ticketCodePlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="font-mono uppercase"
              tabularNums
            />
          </FormField>

          <FormField
            label={copy.ticketPin}
            required
            error={fieldErrors.pinCode}
            hint="4 a 8 dígitos de seguridad"
          >
            <Input
              name="pinCode"
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={pinCode}
              onChange={(e) =>
                onPinCodeChange(e.target.value.replace(/\D/g, ""))
              }
              placeholder="4 a 8 dígitos"
              autoComplete="off"
              tabularNums
            />
          </FormField>

          <FormField
            label="Total del ticket (MXN)"
            required
            error={fieldErrors.totalPesos}
            hint="Monto exacto pagado (ej. 690.00)"
          >
            <Input
              name="totalPesos"
              type="text"
              inputMode="decimal"
              value={totalPesos}
              onChange={(e) => onTotalPesosChange(e.target.value)}
              placeholder="Ej. 690.00"
              autoComplete="off"
              tabularNums
            />
          </FormField>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[var(--radius-control)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-4 py-3 text-sm font-medium text-[var(--ink-primary)]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <p className="inline-flex items-center gap-2 text-xs text-[var(--ink-muted)]">
            <LockKeyhole className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} aria-hidden="true" />
            <span>
              Tus datos de consumo se verifican antes de mostrar el resumen.
            </span>
          </p>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isSubmitting}
          >
            <Search className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>{copy.verify}</span>
          </Button>
        </div>
      </form>
    </GlassPanel>
  );
}
