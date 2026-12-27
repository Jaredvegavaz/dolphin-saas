"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { EmptyState, FormField, Input, StatusPill, toast } from "@dolphin/ui";
import { listAttendanceRecordsAction } from "@/actions/hr-attendance";
import { validateAttendanceAction } from "@/actions/hr-attendance-approvals";
import { ListToolbar, type FilterGroup } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import type { LocationSummary } from "@/lib/session";
import { describeMinutes, ISO_DATE_REGEX } from "@/schemas/hr";
import { AttendanceDialog } from "./AttendanceDialog";
import { AttendanceEditDialog, type AttendanceDialogMode } from "./AttendanceEditDialog";
import { formatClock, formatWorkDay } from "./format";
import type { AttendanceRowDto } from "./types";

const STATE_PILLS: Record<
  AttendanceRowDto["state"],
  { label: string; variant: "occupied" | "warning" | "danger" } | null
> = {
  OPEN: { label: "Trabajando", variant: "occupied" },
  DRAFT: { label: "Por aprobar", variant: "warning" },
  VALIDATED: null,
  REFUSED: { label: "Rechazada", variant: "danger" },
};

/** An entry without exit from another day is not somebody working: they forgot to clock out. */
function describeState(record: AttendanceRowDto, todayIso: string) {
  return record.state === "OPEN" && record.workDateIso.slice(0, 10) < todayIso
    ? { label: "Falta su salida", variant: "warning" as const }
    : STATE_PILLS[record.state];
}

const STATE_OPTIONS = [
  { value: "ALL", label: "Todas" },
  { value: "DRAFT", label: "Por aprobar" },
  { value: "OPEN", label: "Trabajando ahora" },
  { value: "VALIDATED", label: "Aprobadas" },
  { value: "REFUSED", label: "Rechazadas" },
];

/** Who came in, how long they stayed, and what is still waiting for a yes. */
export function AttendanceTab({
  records,
  onRecordsChange,
  locations,
  timezone,
  activeLocationId,
  defaultDateFrom,
  defaultDateTo,
  canManageTeam,
}: {
  records: AttendanceRowDto[];
  onRecordsChange: (next: AttendanceRowDto[]) => void;
  locations: LocationSummary[];
  timezone: string;
  activeLocationId: string;
  defaultDateFrom: string;
  defaultDateTo: string;
  canManageTeam: boolean;
}) {
  const [period, setPeriod] = useState({ from: defaultDateFrom, to: defaultDateTo });
  const [choosingDates, setChoosingDates] = useState(false);
  const [branch, setBranch] = useState(activeLocationId);
  const [state, setState] = useState("ALL");
  const [openRecord, setOpenRecord] = useState<AttendanceRowDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<{
    record: AttendanceRowDto;
    mode: AttendanceDialogMode;
  } | null>(null);

  const visible = records.filter(
    (record) =>
      (branch === "ALL" || record.locationId === branch) &&
      (state === "ALL" || record.state === state),
  );

  async function loadPeriod(next: { from: string; to: string }) {
    setPeriod(next);
    // While somebody types the year the dates are still incomplete.
    if (!ISO_DATE_REGEX.test(next.from) || !ISO_DATE_REGEX.test(next.to) || next.from > next.to) {
      return;
    }
    const result = await listAttendanceRecordsAction({
      dateFrom: next.from,
      dateTo: next.to,
      locationId: "ALL",
      state: "ALL",
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    onRecordsChange(result.data);
  }

  function replaceRow(updated: AttendanceRowDto) {
    onRecordsChange(records.map((record) => (record.id === updated.id ? updated : record)));
  }

  async function approve(record: AttendanceRowDto) {
    setSaving(true);
    try {
      const result = await validateAttendanceAction({ attendanceId: record.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Asistencia aprobada");
      replaceRow(result.data);
      setOpenRecord(null);
    } finally {
      setSaving(false);
    }
  }

  const filters: FilterGroup[] = [
    {
      id: "state",
      label: "Mostrar",
      value: state,
      defaultValue: "ALL",
      options: STATE_OPTIONS,
      onChange: setState,
    },
    {
      id: "period",
      label: "Fechas",
      value: choosingDates ? "custom" : "recent",
      defaultValue: "recent",
      options: [
        { value: "recent", label: "Últimas dos semanas" },
        { value: "custom", label: "Elegir fechas" },
      ],
      onChange: (value) => {
        setChoosingDates(value === "custom");
        if (value === "recent") void loadPeriod({ from: defaultDateFrom, to: defaultDateTo });
      },
    },
  ];
  if (locations.length > 1) {
    filters.push({
      id: "branch",
      label: "Sucursal",
      value: branch,
      defaultValue: activeLocationId,
      options: [
        { value: "ALL", label: "Todas" },
        ...locations.map(({ id, name }) => ({ value: id, label: name })),
      ],
      onChange: setBranch,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <ListToolbar filters={filters} />

      {choosingDates ? (
        <div className="grid max-w-md grid-cols-2 gap-3">
          <FormField label="Desde">
            <Input
              type="date"
              value={period.from}
              onChange={(event) => void loadPeriod({ ...period, from: event.target.value })}
              className="tabular-nums"
            />
          </FormField>
          <FormField label="Hasta">
            <Input
              type="date"
              value={period.to}
              onChange={(event) => void loadPeriod({ ...period, to: event.target.value })}
              className="tabular-nums"
            />
          </FormField>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" aria-hidden="true" />}
          title="Nadie ha registrado su entrada aquí"
          description="Tu equipo registra su entrada y su salida con su PIN en el reloj checador."
        />
      ) : (
        <RowList label="Asistencias">
          {visible.map((record) => {
            const pill = describeState(record, defaultDateTo);
            return (
              <RowButton
                key={record.id}
                gridClassName="md:grid-cols-[minmax(0,1fr)_8rem_8rem_1rem]"
                title={record.employeeName}
                subtitle={
                  <span className="tabular-nums">
                    {formatWorkDay(record.workDateIso)} ·{" "}
                    {record.checkOutAtIso
                      ? `${formatClock(record.checkInAtIso, timezone)} a ${formatClock(record.checkOutAtIso, timezone)}`
                      : `entró a las ${formatClock(record.checkInAtIso, timezone)}`}
                  </span>
                }
                onOpen={() => setOpenRecord(record)}
              >
                <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                  {record.checkOutAtIso ? describeMinutes(record.workedMinutes) : null}
                </span>
                <span>
                  {pill ? <StatusPill variant={pill.variant}>{pill.label}</StatusPill> : null}
                </span>
              </RowButton>
            );
          })}
        </RowList>
      )}

      <AttendanceDialog
        record={openRecord}
        timezone={timezone}
        canManageTeam={canManageTeam}
        saving={saving}
        onClose={() => setOpenRecord(null)}
        onApprove={(record) => void approve(record)}
        onEdit={(record, mode) => {
          setOpenRecord(null);
          setEditing({ record, mode });
        }}
      />
      <AttendanceEditDialog
        record={editing?.record ?? null}
        mode={editing?.mode ?? "edit"}
        timezone={timezone}
        onClose={() => setEditing(null)}
        onUpdated={replaceRow}
      />
    </div>
  );
}
