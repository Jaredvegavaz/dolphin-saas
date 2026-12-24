"use client";

import { formatCurrency, formatDateTime } from "@dolphin/i18n";
import { GlassPanel, StatusPill } from "@dolphin/ui";
import { formatMinutesAsHours } from "@/schemas/hr";
import { PAYROLL_STATUS_LABELS, type PayrollBatchHistoryDto } from "./types";

export function PayrollBatchesSection({
  batches,
}: {
  batches: PayrollBatchHistoryDto[];
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-semibold text-[var(--ink-primary)]">
        Historial de lotes exportados
      </h3>
      {batches.length === 0 ? (
        <p className="text-xs text-[var(--ink-muted)]">
          Aún no se han generado descargas de nómina en esta organización.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {batches.map((batch) => (
            <GlassPanel
              key={batch.id}
              plane={1}
              radius="card"
              className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill variant="available">{PAYROLL_STATUS_LABELS[batch.status]}</StatusPill>
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {batch.periodStartIso.slice(0, 10)} →{" "}
                  {batch.periodEndIso.slice(0, 10)}
                </span>
                <span className="text-[var(--ink-secondary)]">
                  {batch.locationName}
                  {batch.exportedByName ? ` · Por ${batch.exportedByName}` : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 tabular-nums">
                <span>
                  Reg: {formatMinutesAsHours(batch.totalRegularMinutes)} · Ext:{" "}
                  {formatMinutesAsHours(batch.totalOvertimeMinutes)}
                </span>
                <strong className="text-[var(--ink-primary)]">
                  Bruto:{" "}
                  {formatCurrency(batch.totalGrossEstimateCents, {
                    currency: "MXN",
                  })}
                </strong>
                <span className="text-[var(--accent-secondary)]">
                  Propinas:{" "}
                  {formatCurrency(batch.totalReportedTipsCents, {
                    currency: "MXN",
                  })}
                </span>
                <span className="text-[var(--ink-muted)]">
                  {formatDateTime(batch.createdAtIso)}
                </span>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
    </section>
  );
}
