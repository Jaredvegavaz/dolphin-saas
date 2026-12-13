"use client";

import { useMemo, useState } from "react";
import { CheckCheck, ClipboardCheck } from "lucide-react";
import {
  Button,
  EmptyState,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { listAttendanceRecordsAction } from "@/actions/hr-attendance";
import {
  bulkValidateAttendanceAction,
  validateAttendanceAction,
} from "@/actions/hr-attendance-approvals";
import { esMxMessages } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import type { AttendanceRecordStateValue } from "@/schemas/hr";
import {
  AttendanceEditDialog,
  type AttendanceDialogMode,
} from "./AttendanceEditDialog";
import { AttendanceRowCard } from "./AttendanceRowCard";
import type { AttendanceRowDto } from "./types";

const STATE_OPTIONS: ReadonlyArray<{
  value: "ALL" | AttendanceRecordStateValue;
  label: string;
}> = [
  { value: "ALL", label: "Todos" },
  { value: "OPEN", label: "En turno" },
  { value: "DRAFT", label: "Por validar" },
  { value: "VALIDATED", label: "Validadas" },
  { value: "REFUSED", label: "Rechazadas" },
];

export function AttendanceApprovalsTab({
  records,
  onRecordsChange,
  locations,
  activeTimezone,
  defaultDateFrom,
  defaultDateTo,
  canManageTeam,
}: {
  records: AttendanceRowDto[];
  onRecordsChange: (next: AttendanceRowDto[]) => void;
  locations: LocationSummary[];
  activeTimezone: string;
  defaultDateFrom: string;
  defaultDateTo: string;
  canManageTeam: boolean;
}) {
  const [dateFrom, setDateFrom] = useState(defaultDateFrom);
  const [dateTo, setDateTo] = useState(defaultDateTo);
  const [locationId, setLocationId] = useState("ALL");
  const [stateFilter, setStateFilter] = useState<
    "ALL" | AttendanceRecordStateValue
  >("ALL");
  const [loadingFilter, setLoadingFilter] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [dialogTarget, setDialogTarget] = useState<{
    record: AttendanceRowDto;
    mode: AttendanceDialogMode;
  } | null>(null);

  const visibleRecords = useMemo(() => {
    return records.filter((row) => {
      if (locationId !== "ALL" && row.locationId !== locationId) return false;
      if (stateFilter !== "ALL" && row.state !== stateFilter) return false;
      return true;
    });
  }, [locationId, records, stateFilter]);

  const approvableIds = useMemo(
    () =>
      visibleRecords
        .filter(
          (r) =>
            r.checkOutAtIso !== null &&
            (r.state === "DRAFT" || r.state === "REFUSED"),
        )
        .map((r) => r.id),
    [visibleRecords],
  );

  async function handleRefreshFilters() {
    setLoadingFilter(true);
    try {
      const res = await listAttendanceRecordsAction({
        dateFrom,
        dateTo,
        locationId,
        state: stateFilter,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onRecordsChange(res.data);
      setSelectedIds(new Set());
    } finally {
      setLoadingFilter(false);
    }
  }

  function replaceRow(updated: AttendanceRowDto) {
    onRecordsChange(
      records.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(updated.id);
      return next;
    });
  }

  async function handleQuickValidate(record: AttendanceRowDto) {
    setBusyId(record.id);
    try {
      const res = await validateAttendanceAction({ attendanceId: record.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(esMxMessages.hr.approvals.approvedSuccess);
      replaceRow(res.data);
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkValidate() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await bulkValidateAttendanceAction({ attendanceIds: ids });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const updatedMap = new Map(res.data.updatedRows.map((r) => [r.id, r]));
      onRecordsChange(records.map((r) => updatedMap.get(r.id) ?? r));
      setSelectedIds(new Set());
      toast.success(
        `${res.data.validatedIds.length} asistencias validadas correctamente`,
      );
    } finally {
      setBulkBusy(false);
    }
  }

  function toggleRowSelection(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label={esMxMessages.hr.payroll.from}>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="tabular-nums"
            />
          </FormField>
          <FormField label={esMxMessages.hr.payroll.to}>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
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
          <div className="flex items-end">
            <Button
              type="button"
              variant="brand"
              size="md"
              loading={loadingFilter}
              onClick={handleRefreshFilters}
              className="w-full"
            >
              Consultar periodo
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {STATE_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                type="button"
                size="sm"
                variant={stateFilter === opt.value ? "brand" : "glass"}
                onClick={() => setStateFilter(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          {canManageTeam && approvableIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.size === approvableIds.length
                      ? new Set()
                      : new Set(approvableIds),
                  )
                }
              >
                {selectedIds.size === approvableIds.length
                  ? "Deseleccionar"
                  : `Seleccionar pendientes (${approvableIds.length})`}
              </Button>
              {selectedIds.size > 0 ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={bulkBusy}
                  onClick={handleBulkValidate}
                >
                  <CheckCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Validar seleccionadas ({selectedIds.size})</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </GlassPanel>

      {visibleRecords.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" aria-hidden="true" />}
          title={esMxMessages.hr.approvals.empty}
          description="Ajusta el rango de fechas o registra entradas desde el reloj checador."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {visibleRecords.map((row) => (
            <AttendanceRowCard
              key={row.id}
              row={row}
              activeTimezone={activeTimezone}
              canManageTeam={canManageTeam}
              isChecked={selectedIds.has(row.id)}
              isBusy={busyId === row.id}
              onToggleSelect={toggleRowSelection}
              onQuickValidate={handleQuickValidate}
              onOpenDialog={(targetRow, mode) =>
                setDialogTarget({ record: targetRow, mode })
              }
            />
          ))}
        </div>
      )}

      <AttendanceEditDialog
        record={dialogTarget?.record ?? null}
        mode={dialogTarget?.mode ?? "edit"}
        timezone={activeTimezone}
        onClose={() => setDialogTarget(null)}
        onUpdated={replaceRow}
      />
    </div>
  );
}
