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
import { upsertShiftScheduleAction } from "@/actions/hr-schedules";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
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
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ShiftScheduleDto | null;
  locations: LocationSummary[];
  defaultLocationId: string;
  onSaved: (schedule: ShiftScheduleDto) => void;
  onDelete: (schedule: ShiftScheduleDto) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Editar horario" : "Nuevo horario"}
          </DialogTitle>
          <DialogDescription>
            Guárdalo una vez y asígnalo a quien quieras.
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
            onDelete={onDelete}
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
  onDelete,
}: {
  editing: ShiftScheduleDto | null;
  locations: LocationSummary[];
  defaultLocationId: string;
  onClose: () => void;
  onSaved: (schedule: ShiftScheduleDto) => void;
  onDelete: (schedule: ShiftScheduleDto) => void;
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
      toast.success("Horario guardado");
      onSaved(res.data);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <FormField label="Nombre" required>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Mañana"
          maxLength={60}
          disabled={submitting}
        />
      </FormField>

      <div className="grid grid-cols-2 gap-4">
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
      </div>

      <FormField label="Días" required>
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

      <MoreOptions
        hint={
          locations.length > 1 ? "Descanso, sucursal y pausar este horario" : "Descanso y pausar este horario"
        }
      >
        <FormField label="Minutos de descanso que no se pagan" required>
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
        {locations.length > 1 ? (
          <FormField label="Sucursal" required>
            <Select value={locationId} onValueChange={setLocationId} disabled={submitting}>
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
        ) : null}
        <SettingRow
          label="Se puede asignar"
          checked={isActive}
          disabled={submitting}
          onCheckedChange={setIsActive}
        />
        {editing ? (
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 self-start text-[var(--status-danger)]"
            onClick={() => onDelete(editing)}
          >
            Eliminar horario
          </Button>
        ) : null}
      </MoreOptions>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          Guardar
        </Button>
      </DialogFooter>
    </form>
  );
}
