"use client";

import { useState } from "react";
import { CalendarClock } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  StatusPill,
  toast,
} from "@dolphin/ui";
import {
  deleteShiftAssignmentAction,
  updateShiftAssignmentStatusAction,
} from "@/actions/hr-assignments";
import { deleteShiftScheduleAction } from "@/actions/hr-schedules";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import type { LocationSummary } from "@/lib/session";
import type { ShiftAssignmentStatusValue } from "@/schemas/hr";
import { AssignShiftDialog } from "./AssignShiftDialog";
import { describeDays, formatClock, formatHour, formatWorkDay } from "./format";
import { ScheduleFormDialog } from "./ScheduleFormDialog";
import { SHIFT_STATUS_LABELS, ShiftDialog } from "./ShiftDialog";
import type { HrAdminEmployeeDto, ShiftAssignmentDto, ShiftScheduleDto } from "./types";

const ROW_GRID = "md:grid-cols-[minmax(0,1fr)_auto_1rem]";

type DeleteTarget = { kind: "schedule" | "shift"; id: string; label: string };

export function SchedulesTab({
  schedules,
  onSchedulesChange,
  assignments,
  onAssignmentsChange,
  employees,
  locations,
  activeLocation,
  todayStr,
  canManageTeam,
  creating,
  onCreatingChange,
}: {
  schedules: ShiftScheduleDto[];
  onSchedulesChange: (next: ShiftScheduleDto[]) => void;
  assignments: ShiftAssignmentDto[];
  onAssignmentsChange: (next: ShiftAssignmentDto[]) => void;
  employees: HrAdminEmployeeDto[];
  locations: LocationSummary[];
  activeLocation: LocationSummary;
  todayStr: string;
  canManageTeam: boolean;
  creating: "shift" | "schedule" | null;
  onCreatingChange: (creating: "shift" | "schedule" | null) => void;
}) {
  const [branch, setBranch] = useState("ALL");
  const [editing, setEditing] = useState<ShiftScheduleDto | null>(null);
  const [openShift, setOpenShift] = useState<ShiftAssignmentDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [busy, setBusy] = useState(false);

  const hasBranches = locations.length > 1;
  const visibleSchedules = schedules.filter(
    (schedule) => branch === "ALL" || schedule.locationId === branch,
  );
  const visibleShifts = assignments.filter(
    (shift) => branch === "ALL" || shift.locationId === branch,
  );

  function saveLocally(saved: ShiftScheduleDto) {
    const exists = schedules.some((schedule) => schedule.id === saved.id);
    onSchedulesChange(
      exists
        ? schedules.map((schedule) => (schedule.id === saved.id ? saved : schedule))
        : [...schedules, saved],
    );
  }

  async function changeStatus(shift: ShiftAssignmentDto, status: ShiftAssignmentStatusValue) {
    setBusy(true);
    try {
      const result = await updateShiftAssignmentStatusAction({ assignmentId: shift.id, status });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onAssignmentsChange(
        assignments.map((item) => (item.id === result.data.id ? result.data : item)),
      );
      setOpenShift(result.data);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(target: DeleteTarget) {
    setBusy(true);
    try {
      const result =
        target.kind === "schedule"
          ? await deleteShiftScheduleAction({ scheduleId: target.id })
          : await deleteShiftAssignmentAction({ assignmentId: target.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (target.kind === "schedule") {
        onSchedulesChange(schedules.filter((schedule) => schedule.id !== target.id));
      } else {
        onAssignmentsChange(assignments.filter((shift) => shift.id !== target.id));
      }
      toast.success(target.kind === "schedule" ? "Horario eliminado" : "Turno eliminado");
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {hasBranches ? (
        <ListToolbar
          filters={[
            {
              id: "branch",
              label: "Sucursal",
              value: branch,
              defaultValue: "ALL",
              options: [
                { value: "ALL", label: "Todas" },
                ...locations.map(({ id, name }) => ({ value: id, label: name })),
              ],
              onChange: setBranch,
            },
          ]}
        />
      ) : null}

      <section className="flex flex-col gap-2" aria-labelledby="shifts-title">
        <h2 id="shifts-title" className="text-base font-semibold text-[var(--ink-primary)]">
          Quién trabaja
        </h2>
        {visibleShifts.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-6 w-6" aria-hidden="true" />}
            title="Nadie tiene turno asignado"
            description="Asigna un turno a cada persona para saber a qué hora le toca."
          />
        ) : (
          <RowList label="Turnos asignados">
            {visibleShifts.map((shift) => (
              <RowButton
                key={shift.id}
                gridClassName={ROW_GRID}
                title={shift.employeeName}
                subtitle={
                  <span className="tabular-nums">
                    {formatWorkDay(shift.shiftDateIso)} ·{" "}
                    {formatClock(shift.startsAtIso, activeLocation.timezone)} a{" "}
                    {formatClock(shift.endsAtIso, activeLocation.timezone)}
                    {hasBranches ? ` · ${shift.locationName}` : ""}
                  </span>
                }
                onOpen={() => setOpenShift(shift)}
              >
                <span>
                  {shift.status === "SCHEDULED" ? null : (
                    <StatusPill variant={shift.status === "NO_SHOW" ? "danger" : "neutral"}>
                      {SHIFT_STATUS_LABELS[shift.status]}
                    </StatusPill>
                  )}
                </span>
              </RowButton>
            ))}
          </RowList>
        )}
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="schedules-title">
        <h2 id="schedules-title" className="text-base font-semibold text-[var(--ink-primary)]">
          Tus horarios
        </h2>
        {visibleSchedules.length === 0 ? (
          <p className="text-sm text-[var(--ink-secondary)]">
            Guarda los que más usas, como Mañana o Tarde, y asígnalos con un toque.
          </p>
        ) : (
          <RowList label="Horarios guardados">
            {visibleSchedules.map((schedule) => (
              <RowButton
                key={schedule.id}
                gridClassName={ROW_GRID}
                title={schedule.name}
                subtitle={
                  <span className="tabular-nums">
                    {formatHour(schedule.startTimeHHMM)} a {formatHour(schedule.endTimeHHMM)} ·{" "}
                    {describeDays(schedule.daysOfWeek)}
                    {hasBranches ? ` · ${schedule.locationName}` : ""}
                  </span>
                }
                onOpen={() => canManageTeam && setEditing(schedule)}
              >
                <span>
                  {schedule.isActive ? null : <StatusPill variant="neutral">Pausado</StatusPill>}
                </span>
              </RowButton>
            ))}
          </RowList>
        )}
      </section>

      <ScheduleFormDialog
        open={creating === "schedule" || editing !== null}
        onOpenChange={(open) => {
          if (open) return;
          setEditing(null);
          onCreatingChange(null);
        }}
        editing={editing}
        locations={locations}
        defaultLocationId={activeLocation.id}
        onSaved={saveLocally}
        onDelete={(schedule) => {
          setEditing(null);
          setDeleteTarget({ kind: "schedule", id: schedule.id, label: schedule.name });
        }}
      />
      <AssignShiftDialog
        open={creating === "shift"}
        onOpenChange={(open) => !open && onCreatingChange(null)}
        locations={locations}
        defaultLocationId={activeLocation.id}
        defaultDate={todayStr}
        employees={employees}
        schedules={schedules}
        onCreated={(created) => onAssignmentsChange([created, ...assignments])}
      />
      <ShiftDialog
        shift={openShift}
        timezone={activeLocation.timezone}
        canManageTeam={canManageTeam}
        busy={busy}
        onClose={() => setOpenShift(null)}
        onStatusChange={(shift, status) => void changeStatus(shift, status)}
        onDelete={(shift) => {
          setOpenShift(null);
          setDeleteTarget({
            kind: "shift",
            id: shift.id,
            label: `el turno de ${shift.employeeName}`,
          });
        }}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>¿Eliminar {deleteTarget?.label}?</DialogTitle>
            <DialogDescription>Las asistencias ya registradas se conservan.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button type="button" variant="glass" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={busy}
              onClick={() => deleteTarget && void confirmDelete(deleteTarget)}
            >
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
