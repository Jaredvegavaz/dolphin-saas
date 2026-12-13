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
  Switch,
  toast,
} from "@dolphin/ui";
import { upsertShiftScheduleAction } from "@/actions/hr-schedules";
import type { LocationSummary } from "@/lib/session";
import { DAY_OF_WEEK_ITEMS } from "@/schemas/hr";
import type { ShiftScheduleDto } from "./types";

export function ScheduleFormDialog({
  open,
  onOpenChange,
  editing,
  locations,
  defaultLocationId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ShiftScheduleDto | null;
  locations: LocationSummary[];
  defaultLocationId: string;
  onSaved: (schedule: ShiftScheduleDto) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Editar horario" : "Nueva plantilla de horario"}
          </DialogTitle>
          <DialogDescription>
            Define jornadas recurrentes (Matutino, Vespertino, Nocturno) por
            sucursal.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <ScheduleFormBody
            key={`${editing?.id ?? "new"}-${defaultLocationId}`}
            editing={editing}
            locations={locations}
            defaultLocationId={defaultLocationId}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ScheduleFormBody({
  editing,
  locations,
  defaultLocationId,
  onClose,
  onSaved,
}: {
  editing: ShiftScheduleDto | null;
  locations: LocationSummary[];
  defaultLocationId: string;
  onClose: () => void;
  onSaved: (schedule: ShiftScheduleDto) => void;
}) {
  const [locationId, setLocationId] = useState(
    () => editing?.locationId ?? defaultLocationId,
  );
  const [name, setName] = useState(() => editing?.name ?? "");
  const [startTimeHHMM, setStartTimeHHMM] = useState(
    () => editing?.startTimeHHMM ?? "08:00",
  );
  const [endTimeHHMM, setEndTimeHHMM] = useState(
    () => editing?.endTimeHHMM ?? "16:00",
  );
  const [unpaidBreakMinutes, setUnpaidBreakMinutes] = useState(() =>
    editing ? String(editing.unpaidBreakMinutes) : "30",
  );
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    () => editing?.daysOfWeek ?? [1, 2, 3, 4, 5, 6],
  );
  const [isActive, setIsActive] = useState(() => editing?.isActive ?? true);
  const [submitting, setSubmitting] = useState(false);

  function toggleDay(dayValue: number) {
    setDaysOfWeek((prev) =>
      prev.includes(dayValue)
        ? prev.filter((d) => d !== dayValue)
        : [...prev, dayValue].sort((a, b) => a - b),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const res = await upsertShiftScheduleAction({
        scheduleId: editing?.id,
        locationId,
        name,
        startTimeHHMM,
        endTimeHHMM,
        unpaidBreakMinutes: Number.parseInt(unpaidBreakMinutes, 10) || 0,
        daysOfWeek,
        isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        editing ? "Horario actualizado" : "Plantilla de horario creada",
      );
      onSaved(res.data);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nombre del horario" required>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Matutino"
            maxLength={60}
            disabled={submitting}
          />
        </FormField>

        <FormField label="Sucursal" required>
          <Select
            value={locationId}
            onValueChange={setLocationId}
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
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Hora de entrada" required>
          <Input
            type="time"
            value={startTimeHHMM}
            onChange={(e) => setStartTimeHHMM(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Hora de salida" required>
          <Input
            type="time"
            value={endTimeHHMM}
            onChange={(e) => setEndTimeHHMM(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Descanso no pagado (min)" required>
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

      <FormField label="Días aplicables" required>
        <div className="flex flex-wrap gap-2">
          {DAY_OF_WEEK_ITEMS.map((day) => {
            const active = daysOfWeek.includes(day.value);
            return (
              <Button
                key={day.value}
                type="button"
                size="sm"
                variant={active ? "brand" : "glass"}
                onClick={() => toggleDay(day.value)}
                disabled={submitting}
                aria-pressed={active}
                className="min-h-11 px-3"
              >
                {day.shortLabel}
              </Button>
            );
          })}
        </div>
      </FormField>

      <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3">
        <span className="text-sm font-medium text-[var(--ink-primary)]">
          Horario activo para asignaciones
        </span>
        <Switch
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={submitting}
          aria-label="Horario activo"
        />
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
        <Button type="submit" variant="primary" loading={submitting}>
          {editing ? "Guardar cambios" : "Crear horario"}
        </Button>
      </DialogFooter>
    </form>
  );
}
