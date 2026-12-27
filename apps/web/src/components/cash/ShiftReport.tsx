import { formatCentsToMxn, type ExpectedCashSummary } from "@dolphin/domain";
import { cn } from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";

interface ShiftReportProps {
  expectedCashCents: number;
  countedCashCents: number;
  differenceCents: number;
  summary: ExpectedCashSummary;
  ticketText: string | null;
}

/** "Cuadró", "Faltaron $50.00" or "Sobraron $20.00". */
export function describeDifference(cents: number): string {
  if (cents === 0) return "Cuadró";
  return `${cents < 0 ? "Faltaron" : "Sobraron"} ${formatCentsToMxn(Math.abs(cents))}`;
}

/** How a shift ended: first whether the cash adds up, then what was sold. */
export function ShiftReport({
  expectedCashCents,
  countedCashCents,
  differenceCents,
  summary,
  ticketText,
}: ShiftReportProps) {
  const payments = [
    { label: "Efectivo", cents: summary.cashCents },
    { label: "Tarjeta", cents: summary.cardCents },
    { label: "Transferencia", cents: summary.transferCents },
    { label: "Mercado Pago", cents: summary.walletMpCents },
    { label: "Apps de entrega, ya pagado", cents: summary.deliveryPlatformPrepaidCents },
    { label: "Apps de entrega, en efectivo", cents: summary.deliveryPlatformCashCents },
  ].filter((payment) => payment.cents !== 0);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p
          className={cn(
            "tabular-nums text-3xl font-semibold tracking-[-0.02em]",
            differenceCents < 0 ? "text-[var(--status-danger)]" : "text-[var(--ink-primary)]",
          )}
        >
          {describeDifference(differenceCents)}
        </p>
        <p className="tabular-nums mt-1 text-sm text-[var(--ink-secondary)]">
          Debía haber {formatCentsToMxn(expectedCashCents)} en efectivo y se contaron{" "}
          {formatCentsToMxn(countedCashCents)}.
        </p>
      </div>

      <dl className="divide-y divide-[var(--border-subtle)] text-base text-[var(--ink-primary)]">
        {payments.map((payment) => (
          <div key={payment.label} className="flex justify-between gap-4 py-2.5">
            <dt className="text-[var(--ink-secondary)]">{payment.label}</dt>
            <dd className="tabular-nums">{formatCentsToMxn(payment.cents)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 py-2.5 font-semibold">
          <dt>Total vendido</dt>
          <dd className="tabular-nums">{formatCentsToMxn(summary.totalSalesCents)}</dd>
        </div>
      </dl>

      {ticketText ? (
        <MoreOptions title="Ver el corte completo" hint="Como sale impreso">
          <pre
            tabIndex={0}
            aria-label="Corte de caja"
            className="spatial-focus-ring max-h-80 overflow-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-4 font-mono text-xs leading-relaxed text-[var(--ink-primary)]"
          >
            {ticketText}
          </pre>
        </MoreOptions>
      ) : null}
    </div>
  );
}
