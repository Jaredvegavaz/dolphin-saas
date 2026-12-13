"use client";

import { useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { createShiftAssignmentAction } from "@/actions/hr-assignments";
import { POS_ROLE_LABELS } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import type {
  HrAdminEmployeeDto,
  ShiftAssignmentDto,
  ShiftScheduleDto,
} from "./types";

export function AssignShiftDialog({
  open,
  onOpenChange,
  locations,
  defaultLocationId,
  defaultDate,
  employees,
  schedules,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locations: LocationSummary[];
  defaultLocationId: string;
  defaultDate: string;
  employees: HrAdminEmployeeDto[];
  schedules: ShiftScheduleDto[];
  onCreated: (assignment: ShiftAssignmentDto) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Asignar turno a colaborador</DialogTitle>
          <DialogDescription>
            Vincula una plantilla de horario o define un turno puntual para el
            reloj checador.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <AssignShiftFormBody
            key={`${defaultLocationId}-${defaultDate}`}
            locations={locations}
            defaultLocationId={defaultLocationId}
            defaultDate={defaultDate}
            employees={employees}
            schedules={schedules}
            onClose={() => onOpenChange(false)}
            onCreated={onCreated}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AssignShiftFormBody({
  locations,
  defaultLocationId,
  defaultDate,
  employees,
  schedules,
  onClose,
  onCreated,
}: {
  locations: LocationSummary[];
  defaultLocationId: string;
  defaultDate: string;
  employees: HrAdminEmployeeDto[];
  schedules: ShiftScheduleDto[];
  onClose: () => void;
  onCreated: (assignment: ShiftAssignmentDto) => void;
}) {
  const [locationId, setLocationId] = useState(defaultLocationId);
  const [employeeId, setEmployeeId] = useState(
    () =>
      employees.find((e) => e.isActive && e.locationId === defaultLocationId)
        ?.id ?? "",
  );
  const [scheduleId, setScheduleId] = useState("CUSTOM");
  const [shiftDate, setShiftDate] = useState(defaultDate);
  const [startTimeHHMM, setStartTimeHHMM] = useState("08:00");
  const [endTimeHHMM, setEndTimeHHMM] = useState("16:00");
  const [unpaidBreakMinutes, setUnpaidBreakMinutes] = useState("30");
  const [submitting, setSubmitting] = useState(false);

  const activeBranchEmployees = employees.filter(
    (e) => e.isActive && e.locationId === locationId,
  );
  const activeBranchSchedules = schedules.filter(
    (s) => s.isActive && s.locationId === locationId,
  );

  function handleLocationChange(nextLocId: string) {
    setLocationId(nextLocId);
    setScheduleId("CUSTOM");
    const firstEmp = employees.find(
      (e) => e.isActive && e.locationId === nextLocId,
    );
    setEmployeeId(firstEmp?.id ?? "");
  }

  function handleTemplateChange(nextScheduleId: string) {
    setScheduleId(nextScheduleId);
    const tpl = schedules.find((s) => s.id === nextScheduleId);
    if (tpl) {
      setStartTimeHHMM(tpl.startTimeHHMM);
      setEndTimeHHMM(tpl.endTimeHHMM);
      setUnpaidBreakMinutes(String(tpl.unpaidBreakMinutes));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const res = await createShiftAssignmentAction({
        locationId,
        employeeId,
        scheduleId: scheduleId === "CUSTOM" ? "" : scheduleId,
        shiftDate,
        startTimeHHMM,
        endTimeHHMM,
        unpaidBreakMinutes: Number.parseInt(unpaidBreakMinutes, 10) || 0,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Turno asignado correctamente");
      onCreated(res.data);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Sucursal" required>
          <Select
            value={locationId}
            onValueChange={handleLocationChange}
            disabled={submitting}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={loc.id}>
                  {loc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="Fecha del turno" required>
          <Input
            type="date"
            value={shiftDate}
            onChange={(e) => setShiftDate(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>
      </div>

      <FormField label="Colaborador" required>
        <Select
          value={employeeId}
          onValueChange={setEmployeeId}
          disabled={submitting || activeBranchEmployees.length === 0}
        >
          <SelectTrigger>
            <SelectValue placeholder="Selecciona un colaborador" />
          </SelectTrigger>
          <SelectContent>
            {activeBranchEmployees.map((emp) => (
              <SelectItem key={emp.id} value={emp.id}>
                {emp.fullName} ({POS_ROLE_LABELS[emp.posRole]})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="Plantilla de horario (opcional)">
        <Select
          value={scheduleId}
          onValueChange={handleTemplateChange}
          disabled={submitting}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="CUSTOM">Turno personalizado</SelectItem>
            {activeBranchSchedules.map((sched) => (
              <SelectItem key={sched.id} value={sched.id}>
                {sched.name} ({sched.startTimeHHMM} – {sched.endTimeHHMM})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Entrada" required>
          <Input
            type="time"
            value={startTimeHHMM}
            onChange={(e) => setStartTimeHHMM(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Salida" required>
          <Input
            type="time"
            value={endTimeHHMM}
            onChange={(e) => setEndTimeHHMM(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Descanso (min)" required>
          <Input
            type="number"
            min={0}
            max={180}
            value={unpaidBreakMinutes}
            onChange={(e) => setUnpaidBreakMinutes(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="glass"
          onClick={onClose}
          disabled={submitting}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          disabled={!employeeId}
        >
          Asignar turno
        </Button>
      </DialogFooter>
    </form>
  );
}
