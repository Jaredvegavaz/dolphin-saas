"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Plus } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  toast,
} from "@dolphin/ui";
import {
  deleteShiftAssignmentAction,
  updateShiftAssignmentStatusAction,
} from "@/actions/hr-assignments";
import {
  deleteShiftScheduleAction,
  toggleShiftScheduleAction,
} from "@/actions/hr-schedules";
import type { LocationSummary } from "@/lib/session";
import type { ShiftAssignmentStatusValue } from "@/schemas/hr";
import { AssignShiftDialog } from "./AssignShiftDialog";
import { ScheduleFormDialog } from "./ScheduleFormDialog";
import { ScheduleTemplateCard } from "./ScheduleTemplateCard";
import { ShiftAssignmentsSection } from "./ShiftAssignmentsSection";
import type {
  HrAdminEmployeeDto,
  ShiftAssignmentDto,
  ShiftScheduleDto,
} from "./types";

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
}) {
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] =
    useState<ShiftScheduleDto | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "schedule"; id: string; label: string }
    | { kind: "assignment"; id: string; label: string }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleSchedules = useMemo(
    () =>
      branchFilter === "ALL"
        ? schedules
        : schedules.filter((s) => s.locationId === branchFilter),
    [branchFilter, schedules],
  );

  const visibleAssignments = useMemo(
    () =>
      branchFilter === "ALL"
        ? assignments
        : assignments.filter((a) => a.locationId === branchFilter),
    [assignments, branchFilter],
  );

  function upsertLocalSchedule(saved: ShiftScheduleDto) {
    const exists = schedules.some((s) => s.id === saved.id);
    onSchedulesChange(
      exists
        ? schedules.map((s) => (s.id === saved.id ? saved : s))
        : [...schedules, saved],
    );
  }

  async function handleToggleSchedule(sched: ShiftScheduleDto) {
    setBusyId(sched.id);
    try {
      const res = await toggleShiftScheduleAction({
        scheduleId: sched.id,
        isActive: !sched.isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      upsertLocalSchedule(res.data);
      toast.success(res.data.isActive ? "Horario activado" : "Horario pausado");
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusChange(
    assignment: ShiftAssignmentDto,
    status: ShiftAssignmentStatusValue,
  ) {
    setBusyId(assignment.id);
    try {
      const res = await updateShiftAssignmentStatusAction({
        assignmentId: assignment.id,
        status,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onAssignmentsChange(
        assignments.map((a) => (a.id === res.data.id ? res.data : a)),
      );
      toast.success("Estado de turno actualizado");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === "schedule") {
        const res = await deleteShiftScheduleAction({
          scheduleId: deleteTarget.id,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        onSchedulesChange(schedules.filter((s) => s.id !== deleteTarget.id));
        toast.success("Horario eliminado");
      } else {
        const res = await deleteShiftAssignmentAction({
          assignmentId: deleteTarget.id,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        onAssignmentsChange(
          assignments.filter((a) => a.id !== deleteTarget.id),
        );
        toast.success("Turno eliminado");
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {locations.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={branchFilter === "ALL" ? "brand" : "glass"}
            onClick={() => setBranchFilter("ALL")}
          >
            Todas las sucursales
          </Button>
          {locations.map((loc) => (
            <Button
              key={loc.id}
              type="button"
              size="sm"
              variant={branchFilter === loc.id ? "brand" : "glass"}
              onClick={() => setBranchFilter(loc.id)}
            >
              {loc.name}
            </Button>
          ))}
        </div>
      ) : null}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Plantillas de horario
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Turnos base por sucursal con descanso no pagado y días de operación.
            </p>
          </div>
          {canManageTeam ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingSchedule(null);
                setScheduleOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nuevo horario</span>
            </Button>
          ) : null}
        </div>

        {visibleSchedules.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-6 w-6" aria-hidden="true" />}
            title="Sin plantillas de horario"
            description="Crea horarios como Matutino o Vespertino para asignarlos al equipo."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleSchedules.map((sched) => (
              <ScheduleTemplateCard
                key={sched.id}
                schedule={sched}
                canManageTeam={canManageTeam}
                isBusy={busyId === sched.id}
                onEdit={(target) => {
                  setEditingSchedule(target);
                  setScheduleOpen(true);
                }}
                onToggle={handleToggleSchedule}
                onDelete={(target) =>
                  setDeleteTarget({
                    kind: "schedule",
                    id: target.id,
                    label: target.name,
                  })
                }
              />
            ))}
          </div>
        )}
      </section>

      <ShiftAssignmentsSection
        assignments={visibleAssignments}
        timezone={activeLocation.timezone}
        canManageTeam={canManageTeam}
        busyId={busyId}
        onOpenAssign={() => setAssignOpen(true)}
        onStatusChange={handleStatusChange}
        onRequestDelete={(item) =>
          setDeleteTarget({
            kind: "assignment",
            id: item.id,
            label: `${item.employeeName} (${item.shiftDateIso.slice(0, 10)})`,
          })
        }
      />

      <ScheduleFormDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        editing={editingSchedule}
        locations={locations}
        defaultLocationId={activeLocation.id}
        onSaved={upsertLocalSchedule}
      />

      <AssignShiftDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        locations={locations}
        defaultLocationId={activeLocation.id}
        defaultDate={todayStr}
        employees={employees}
        schedules={schedules}
        onCreated={(created) => onAssignmentsChange([created, ...assignments])}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirmar eliminación</DialogTitle>
            <DialogDescription>
              ¿Deseas eliminar{" "}
              <strong className="text-[var(--ink-primary)]">
                {deleteTarget?.label}
              </strong>
              ? Las asistencias históricas conservarán sus marcas de tiempo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="glass"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deleting}
              onClick={confirmDelete}
            >
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
