import { formatCentsToMxn, type ExpectedCashSummary } from "@dolphin/domain";
import { cn } from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { TicketPaper } from "@/components/screen/TicketPaper";
import { expectedTerminalCents } from "./closing-summary";

interface ShiftReportProps {
  expectedCashCents: number;
  countedCashCents: number;
  differenceCents: number;
  summary: ExpectedCashSummary;
  /** Total of the card terminal's own report, when somebody wrote it. */
  terminalReportCents: number | null;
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
  terminalReportCents,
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
  const terminalCents = expectedTerminalCents(summary);
  const terminalDifference = terminalReportCents === null ? 0 : terminalReportCents - terminalCents;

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

      {terminalReportCents !== null ? (
        <div className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3 py-2.5">
          <p
            className={cn(
              "tabular-nums text-base font-semibold",
              terminalDifference === 0
                ? "text-[var(--ink-primary)]"
                : "text-[var(--status-warning)]",
            )}
          >
            {terminalDifference === 0
              ? "La terminal de tarjetas cuadró"
              : `La terminal dice ${formatCentsToMxn(Math.abs(terminalDifference))} ${terminalDifference > 0 ? "más" : "menos"}`}
          </p>
          <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
            Aquí se cobraron {formatCentsToMxn(terminalCents)} con tarjeta, con propinas, y su
            corte dice {formatCentsToMxn(terminalReportCents)}.
            {terminalDifference === 0
              ? ""
              : " Revisa en Pedidos si un cobro quedó con otra forma de pago."}
          </p>
        </div>
      ) : null}

      <dl className="divide-y divide-[var(--border-subtle)] text-base text-[var(--ink-primary)]">
        {payments.map((payment) => (
          <div key={payment.label} className="flex justify-between gap-4 py-2.5">
            <dt className="text-[var(--ink-secondary)]">{payment.label}</dt>
            <dd className="tabular-nums">{formatCentsToMxn(payment.cents)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 py-2.5 font-semibold">
          <dt>
            Total vendido
            <span className="block text-sm font-normal text-[var(--ink-muted)]">
              Sin propinas y ya sin lo que se devolvió
            </span>
          </dt>
          <dd className="tabular-nums">{formatCentsToMxn(summary.totalSalesCents)}</dd>
        </div>
      </dl>

      {ticketText ? (
        <MoreOptions title="Ver el corte completo" hint="Como sale impreso">
          <TicketPaper text={ticketText} label="Corte de caja" />
        </MoreOptions>
      ) : null}
    </div>
  );
}
