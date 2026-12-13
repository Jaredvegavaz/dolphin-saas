"use client";

import { Pencil } from "lucide-react";
import { formatCurrency } from "@dolphin/i18n";
import { Badge, Button, GlassPanel, Input } from "@dolphin/ui";
import { formatMinutesAsHours } from "@/schemas/hr";
import type { PayrollPreviewRowDto } from "./types";

export interface FiscalMetaDraft {
  rfc: string;
  curp: string;
  nss: string;
}

export function PayrollEmployeeCard({
  row,
  meta,
  onEditRate,
  onMetaChange,
}: {
  row: PayrollPreviewRowDto;
  meta: FiscalMetaDraft | undefined;
  onEditRate: (row: PayrollPreviewRowDto) => void;
  onMetaChange: (
    employeeId: string,
    field: keyof FiscalMetaDraft,
    value: string,
  ) => void;
}) {
  return (
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[var(--ink-primary)]">
              {row.fullName}
            </span>
            <Badge variant="neutral" size="sm">
              {row.employeeCode}
            </Badge>
            <Badge variant="occupied" size="sm">
              {row.department}
            </Badge>
          </div>
          <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
            {row.locationName} · {row.attendanceCount} jornadas · Tarifa{" "}
            <strong className="text-[var(--ink-primary)]">
              {formatCurrency(row.hourlyRateCents, { currency: "MXN" })}/h
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="grid grid-cols-4 gap-3 text-right text-xs">
            <div>
              <p className="text-[var(--ink-muted)]">Regulares</p>
              <p className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {formatMinutesAsHours(row.regularMinutes)}
              </p>
            </div>
            <div>
              <p className="text-[var(--ink-muted)]">Extra</p>
              <p className="tabular-nums font-semibold text-[var(--accent-primary)]">
                {formatMinutesAsHours(row.overtimeMinutes)}
              </p>
            </div>
            <div>
              <p className="text-[var(--ink-muted)]">Bruto est.</p>
              <p className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {formatCurrency(row.grossEstimateCents, { currency: "MXN" })}
              </p>
            </div>
            <div>
              <p className="text-[var(--ink-muted)]">Propinas</p>
              <p className="tabular-nums font-semibold text-[var(--accent-secondary)]">
                {formatCurrency(row.tipsCents, { currency: "MXN" })}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={() => onEditRate(row)}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tarifa</span>
          </Button>
        </div>
      </div>

      <div className="grid gap-2 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-3">
        <Input
          value={meta?.rfc ?? ""}
          onChange={(e) => onMetaChange(row.employeeId, "rfc", e.target.value)}
          placeholder="RFC opcional (13 chars)"
          maxLength={13}
          aria-label={`RFC de ${row.fullName}`}
          className="uppercase tabular-nums"
        />
        <Input
          value={meta?.curp ?? ""}
          onChange={(e) => onMetaChange(row.employeeId, "curp", e.target.value)}
          placeholder="CURP opcional (18 chars)"
          maxLength={18}
          aria-label={`CURP de ${row.fullName}`}
          className="uppercase tabular-nums"
        />
        <Input
          value={meta?.nss ?? ""}
          onChange={(e) => onMetaChange(row.employeeId, "nss", e.target.value)}
          placeholder="NSS opcional (11 dígitos)"
          maxLength={11}
          aria-label={`NSS de ${row.fullName}`}
          className="tabular-nums"
        />
      </div>
    </GlassPanel>
  );
}
