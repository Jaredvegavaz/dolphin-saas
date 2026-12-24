"use client";

import { useState, type FormEvent } from "react";
import { Download, FileSpreadsheet, RefreshCw, ShieldAlert } from "lucide-react";
import { formatCurrency } from "@dolphin/i18n";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  toast,
} from "@dolphin/ui";
import {
  exportPayrollBatchAction,
  previewPayrollPeriodAction,
  updateEmployeeHourlyRateAction,
} from "@/actions/hr-payroll";
import { esMxMessages } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import { formatMinutesAsHours } from "@/schemas/hr";
import { PayrollBatchesSection } from "./PayrollBatchesSection";
import {
  PayrollEmployeeCard,
  type FiscalMetaDraft,
} from "./PayrollEmployeeCard";
import type {
  PayrollBatchHistoryDto,
  PayrollPreviewRowDto,
  PayrollPreviewSummaryDto,
} from "./types";

function triggerCsvDownload(fileName: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function PayrollExportTab({
  initialPreview,
  batches,
  onBatchesChange,
  locations,
  canManageTeam,
}: {
  initialPreview: PayrollPreviewSummaryDto;
  batches: PayrollBatchHistoryDto[];
  onBatchesChange: (next: PayrollBatchHistoryDto[]) => void;
  locations: LocationSummary[];
  canManageTeam: boolean;
}) {
  const [periodStart, setPeriodStart] = useState(initialPreview.periodStart);
  const [periodEnd, setPeriodEnd] = useState(initialPreview.periodEnd);
  const [locationId, setLocationId] = useState("ALL");
  const [onlyValidated, setOnlyValidated] = useState(
    initialPreview.onlyValidated,
  );
  const [overtimeMultiplier, setOvertimeMultiplier] = useState(
    String(initialPreview.overtimeMultiplier),
  );
  const [includeBom, setIncludeBom] = useState(true);
  const [preview, setPreview] =
    useState<PayrollPreviewSummaryDto>(initialPreview);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [metaByEmployee, setMetaByEmployee] = useState<
    Record<string, FiscalMetaDraft>
  >({});
  const [rateTarget, setRateTarget] = useState<PayrollPreviewRowDto | null>(
    null,
  );
  const [ratePesosInput, setRatePesosInput] = useState("");
  const [savingRate, setSavingRate] = useState(false);

  if (!canManageTeam) {
    return (
      <GlassPanel
        plane={1}
        radius="card"
        className="flex items-center gap-3 p-5 text-sm text-[var(--ink-secondary)]"
      >
        <ShieldAlert
          className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
          aria-hidden="true"
        />
        <span>
          Solo propietarios o administradores pueden consultar tarifas y generar
          exportaciones de nómina.
        </span>
      </GlassPanel>
    );
  }

  function updateFiscalMeta(
    employeeId: string,
    field: keyof FiscalMetaDraft,
    value: string,
  ) {
    setMetaByEmployee((prev) => ({
      ...prev,
      [employeeId]: {
        rfc: prev[employeeId]?.rfc ?? "",
        curp: prev[employeeId]?.curp ?? "",
        nss: prev[employeeId]?.nss ?? "",
        [field]: value.toUpperCase(),
      },
    }));
  }

  async function refreshPreview() {
    setLoadingPreview(true);
    try {
      const res = await previewPayrollPeriodAction({
        periodStart,
        periodEnd,
        locationId,
        onlyValidated,
        overtimeMultiplier: Number.parseFloat(overtimeMultiplier) || 2,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setPreview(res.data);
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      const employeeMetadata = Object.entries(metaByEmployee).map(
        ([employeeId, meta]) => ({
          employeeId,
          rfc: meta.rfc || undefined,
          curp: meta.curp || undefined,
          nss: meta.nss || undefined,
        }),
      );

      const res = await exportPayrollBatchAction({
        periodStart,
        periodEnd,
        locationId,
        onlyValidated,
        overtimeMultiplier: Number.parseFloat(overtimeMultiplier) || 2,
        includeBom,
        employeeMetadata,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      setPreview(res.data.preview);
      onBatchesChange([res.data.batch, ...batches]);
      triggerCsvDownload(res.data.fileName, res.data.csvContent);
      toast.success(esMxMessages.hr.payroll.exportedSuccess);
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveHourlyRate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rateTarget) return;
    setSavingRate(true);
    try {
      const parsed = Number.parseFloat(ratePesosInput);
      const res = await updateEmployeeHourlyRateAction({
        employeeId: rateTarget.employeeId,
        hourlyRatePesos: Number.isFinite(parsed) ? parsed : 0,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Tarifa por hora actualizada");
      setRateTarget(null);
      await refreshPreview();
    } finally {
      setSavingRate(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label={esMxMessages.hr.payroll.from}>
            <Input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="tabular-nums"
            />
          </FormField>
          <FormField label={esMxMessages.hr.payroll.to}>
            <Input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="tabular-nums"
            />
          </FormField>
          {locations.length > 1 ? (
            <FormField label="Sucursal">
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todas las sucursales</SelectItem>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          ) : null}
          <FormField label="Factor hora extra (LFT)">
            <Input
              type="number"
              min={1}
              max={4}
              step="0.5"
              value={overtimeMultiplier}
              onChange={(e) => setOvertimeMultiplier(e.target.value)}
              className="tabular-nums"
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--ink-primary)]">
              <Switch checked={onlyValidated} onCheckedChange={setOnlyValidated} />
              <span>{esMxMessages.hr.payroll.onlyValidated}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--ink-primary)]">
              <Switch checked={includeBom} onCheckedChange={setIncludeBom} />
              <span>Compatible con Excel y CONTPAQi</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="glass"
              size="md"
              loading={loadingPreview}
              onClick={refreshPreview}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Actualizar vista previa</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={exporting}
              disabled={preview.rows.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Generar y descargar CSV</span>
            </Button>
          </div>
        </div>
      </GlassPanel>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Colaboradores</p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
            {preview.rows.length}
          </p>
        </GlassPanel>
        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Horas regulares / extra
          </p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
            {formatMinutesAsHours(preview.totalRegularMinutes)} ·{" "}
            <span className="text-[var(--accent-primary)]">
              {formatMinutesAsHours(preview.totalOvertimeMinutes)}
            </span>
          </p>
        </GlassPanel>
        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Ingreso bruto estimado
          </p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
            {formatCurrency(preview.totalGrossEstimateCents, { currency: "MXN" })}
          </p>
        </GlassPanel>
        <GlassPanel plane={1} radius="card" className="p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Propinas reportadas
          </p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--accent-secondary)]">
            {formatCurrency(preview.totalReportedTipsCents, { currency: "MXN" })}
          </p>
        </GlassPanel>
      </div>

      {preview.rows.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-6 w-6" aria-hidden="true" />}
          title="Sin percepciones en este periodo"
          description="Valida las asistencias del periodo o desactiva 'Solo asistencias validadas' para incluir borradores."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {preview.rows.map((row) => (
            <PayrollEmployeeCard
              key={row.employeeId}
              row={row}
              meta={metaByEmployee[row.employeeId]}
              onEditRate={(target) => {
                setRateTarget(target);
                setRatePesosInput((target.hourlyRateCents / 100).toFixed(2));
              }}
              onMetaChange={updateFiscalMeta}
            />
          ))}
        </div>
      )}

      <PayrollBatchesSection batches={batches} />

      <Dialog
        open={Boolean(rateTarget)}
        onOpenChange={(open) => !open && setRateTarget(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Tarifa por hora (MXN)</DialogTitle>
            <DialogDescription>
              {rateTarget?.fullName} — Se usa para calcular el ingreso bruto
              estimado y horas extra en el CSV.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveHourlyRate} className="mt-4 flex flex-col gap-4">
            <FormField label="Salario por hora (MXN)" required>
              <Input
                type="number"
                min={0}
                max={50000}
                step="0.01"
                value={ratePesosInput}
                onChange={(e) => setRatePesosInput(e.target.value)}
                disabled={savingRate}
                className="tabular-nums"
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="glass"
                onClick={() => setRateTarget(null)}
                disabled={savingRate}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" loading={savingRate}>
                Guardar tarifa
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
