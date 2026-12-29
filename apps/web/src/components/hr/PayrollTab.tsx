"use client";

import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { formatCurrency } from "@dolphin/i18n";
import {
  Button,
  EmptyState,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { exportPayrollBatchAction, previewPayrollPeriodAction } from "@/actions/hr-payroll";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { RowButton, RowList } from "@/components/screen/RowList";
import { SettingRow } from "@/components/screen/SettingRow";
import type { LocationSummary } from "@/lib/session";
import { describeMinutes, ISO_DATE_REGEX } from "@/schemas/hr";
import { formatWorkDay } from "./format";
import { PayrollEmployeeDialog, type FiscalMetaDraft } from "./PayrollEmployeeDialog";
import type {
  PayrollBatchHistoryDto,
  PayrollPreviewRowDto,
  PayrollPreviewSummaryDto,
} from "./types";

interface PayrollPeriod {
  periodStart: string;
  periodEnd: string;
  locationId: string;
  onlyValidated: boolean;
  overtimeMultiplier: string;
}

function downloadCsv(fileName: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8;" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** What each person earned between two dates, ready for the accountant. */
export function PayrollTab({
  initialPreview,
  batches,
  onBatchesChange,
  locations,
}: {
  initialPreview: PayrollPreviewSummaryDto;
  batches: PayrollBatchHistoryDto[];
  onBatchesChange: (next: PayrollBatchHistoryDto[]) => void;
  locations: LocationSummary[];
}) {
  const [period, setPeriod] = useState<PayrollPeriod>({
    periodStart: initialPreview.periodStart,
    periodEnd: initialPreview.periodEnd,
    locationId: "ALL",
    onlyValidated: initialPreview.onlyValidated,
    overtimeMultiplier: String(initialPreview.overtimeMultiplier),
  });
  const [includeBom, setIncludeBom] = useState(true);
  const [preview, setPreview] = useState(initialPreview);
  const [exporting, setExporting] = useState(false);
  const [openRow, setOpenRow] = useState<PayrollPreviewRowDto | null>(null);
  const [metaByEmployee, setMetaByEmployee] = useState<Record<string, FiscalMetaDraft>>({});

  const request = (target: PayrollPeriod) => ({
    ...target,
    overtimeMultiplier: Number.parseFloat(target.overtimeMultiplier) || 2,
  });

  async function load(target: PayrollPeriod) {
    const result = await previewPayrollPeriodAction(request(target));
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setPreview(result.data);
  }

  function change(patch: Partial<PayrollPeriod>) {
    const next = { ...period, ...patch };
    setPeriod(next);
    // While somebody types the year the dates are still incomplete.
    const isComplete =
      ISO_DATE_REGEX.test(next.periodStart) &&
      ISO_DATE_REGEX.test(next.periodEnd) &&
      next.periodStart <= next.periodEnd;
    if (isComplete) void load(next);
  }

  async function handleDownload() {
    setExporting(true);
    try {
      const result = await exportPayrollBatchAction({
        ...request(period),
        includeBom,
        employeeMetadata: Object.entries(metaByEmployee).map(([employeeId, meta]) => ({
          employeeId,
          rfc: meta.rfc || undefined,
          curp: meta.curp || undefined,
          nss: meta.nss || undefined,
        })),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPreview(result.data.preview);
      onBatchesChange([result.data.batch, ...batches]);
      downloadCsv(result.data.fileName, result.data.csvContent);
      toast.success("Nómina descargada");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-3">
        <FormField label="Desde">
          <Input
            type="date"
            value={period.periodStart}
            onChange={(event) => change({ periodStart: event.target.value })}
            className="tabular-nums"
          />
        </FormField>
        <FormField label="Hasta">
          <Input
            type="date"
            value={period.periodEnd}
            onChange={(event) => change({ periodEnd: event.target.value })}
            className="tabular-nums"
          />
        </FormField>
        {locations.length > 1 ? (
          <FormField label="Sucursal">
            <Select
              value={period.locationId}
              onValueChange={(locationId) => change({ locationId })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todas</SelectItem>
                {locations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        ) : null}
      </div>

      {preview.rows.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-6 w-6" aria-hidden="true" />}
          title="No hay horas para pagar en estas fechas"
          description="Primero aprueba las asistencias o cambia las fechas."
        />
      ) : (
        <>
          <RowList label="Nómina por persona">
            {preview.rows.map((row) => (
              <RowButton
                key={row.employeeId}
                gridClassName="md:grid-cols-[minmax(0,1fr)_10rem_1rem]"
                title={row.fullName}
                subtitle={
                  <span className="tabular-nums">
                    {row.attendanceCount === 1 ? "1 día" : `${row.attendanceCount} días`} ·{" "}
                    {describeMinutes(row.regularMinutes)}
                    {row.overtimeMinutes > 0
                      ? ` · ${describeMinutes(row.overtimeMinutes)} extra`
                      : ""}
                  </span>
                }
                onOpen={() => setOpenRow(row)}
              >
                <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                  {row.hourlyRateCents > 0
                    ? formatCurrency(row.grossEstimateCents)
                    : "Falta su pago por hora"}
                </span>
              </RowButton>
            ))}
          </RowList>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="tabular-nums text-base text-[var(--ink-secondary)]">
              Total{" "}
              <strong className="text-xl font-semibold text-[var(--ink-primary)]">
                {formatCurrency(preview.totalGrossEstimateCents)}
              </strong>
              {preview.totalReportedTipsCents > 0
                ? ` y ${formatCurrency(preview.totalReportedTipsCents)} de propinas`
                : ""}
            </p>
            <Button
              type="button"
              variant="primary"
              loading={exporting}
              onClick={() => void handleDownload()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Descargar nómina
            </Button>
          </div>
        </>
      )}

      <MoreOptions hint="Horas extra, asistencias sin aprobar y formato del archivo">
        <SettingRow
          label="Solo asistencias aprobadas"
          checked={period.onlyValidated}
          onCheckedChange={(onlyValidated) => change({ onlyValidated })}
        />
        <SettingRow
          label="Que abra bien en Excel y CONTPAQi"
          checked={includeBom}
          onCheckedChange={setIncludeBom}
        />
        <FormField
          label="La hora extra se paga"
          hint="Veces el valor de una hora normal. Lo usual es 2."
        >
          <Input
            type="number"
            min={1}
            max={4}
            step="0.5"
            value={period.overtimeMultiplier}
            onChange={(event) => change({ overtimeMultiplier: event.target.value })}
            className="max-w-32 tabular-nums"
          />
        </FormField>
      </MoreOptions>

      {batches.length > 0 ? (
        <MoreOptions title="Nóminas anteriores" hint={`${batches.length} descargadas`}>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {batches.map((batch) => (
              <li
                key={batch.id}
                className="tabular-nums flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="flex flex-col">
                  <span className="font-medium text-[var(--ink-primary)]">
                    {formatWorkDay(batch.periodStartIso)} a {formatWorkDay(batch.periodEndIso)}
                  </span>
                  <span className="text-[var(--ink-secondary)]">
                    {[batch.locationName, batch.exportedByName].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="font-semibold text-[var(--ink-primary)]">
                  {formatCurrency(batch.totalGrossEstimateCents)}
                </span>
              </li>
            ))}
          </ul>
        </MoreOptions>
      ) : null}

      <PayrollEmployeeDialog
        key={openRow?.employeeId ?? "none"}
        row={openRow}
        meta={openRow ? metaByEmployee[openRow.employeeId] : undefined}
        onClose={() => setOpenRow(null)}
        onMetaChange={(employeeId, meta) =>
          setMetaByEmployee((current) => ({ ...current, [employeeId]: meta }))
        }
        onRateSaved={() => load(period)}
      />
    </div>
  );
}
