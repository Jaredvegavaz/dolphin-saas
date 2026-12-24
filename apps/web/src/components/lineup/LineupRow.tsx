"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { POS_ROLE_LABELS } from "@/lib/i18n";
import type { LineupKitchen, LineupPerson, LineupSchedule, LineupShift } from "./types";

const NO_SHIFT = "NONE";
const CURRENT_CUSTOM = "CURRENT";
const OTHER_HOURS = "OTHER";
const NO_KITCHEN = "NONE";

function getShiftValue(shift: LineupShift | null, schedules: readonly LineupSchedule[]): string {
  if (!shift) return NO_SHIFT;
  const matches = schedules.some(
    (schedule) =>
      schedule.id === shift.scheduleId &&
      schedule.startTimeHHMM === shift.startTimeHHMM &&
      schedule.endTimeHHMM === shift.endTimeHHMM,
  );
  return matches ? shift.scheduleId! : CURRENT_CUSTOM;
}

export function LineupRow({
  person,
  schedules,
  kitchens,
  disabled,
  onPickSchedule,
  onPickCustom,
  onRemove,
  onPickKitchen,
}: {
  person: LineupPerson;
  schedules: readonly LineupSchedule[];
  /** Empty when this person does not work in a kitchen. */
  kitchens: readonly LineupKitchen[];
  disabled: boolean;
  onPickSchedule: (shift: LineupShift | null, scheduleId: string) => void;
  onPickCustom: (shift: LineupShift | null) => void;
  onRemove: (shift: LineupShift) => void;
  onPickKitchen: (shift: LineupShift, kitchenStationId: string | null) => void;
}) {
  function handleShiftChange(shift: LineupShift | null, value: string) {
    if (value === OTHER_HOURS) onPickCustom(shift);
    else if (value !== NO_SHIFT) onPickSchedule(shift, value);
    else if (shift) onRemove(shift);
  }

  const shifts: Array<LineupShift | null> = person.shifts.length > 0 ? person.shifts : [null];

  return (
    <li className="grid items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-[var(--ink-primary)]">{person.fullName}</span>
        <span className="text-xs text-[var(--ink-secondary)]">
          {POS_ROLE_LABELS[person.posRole]}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {shifts.map((shift) => (
          <div key={shift?.id ?? NO_SHIFT} className="grid gap-2 sm:grid-cols-2">
            <Select
              value={getShiftValue(shift, schedules)}
              onValueChange={(value) => handleShiftChange(shift, value)}
              disabled={disabled}
            >
              <SelectTrigger aria-label={`Turno de ${person.fullName}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_SHIFT}>Sin turno</SelectItem>
                {shift && getShiftValue(shift, schedules) === CURRENT_CUSTOM ? (
                  <SelectItem value={CURRENT_CUSTOM}>
                    {shift.startTimeHHMM} a {shift.endTimeHHMM}
                  </SelectItem>
                ) : null}
                {schedules.map((schedule) => (
                  <SelectItem key={schedule.id} value={schedule.id}>
                    {schedule.name} · {schedule.startTimeHHMM} a {schedule.endTimeHHMM}
                  </SelectItem>
                ))}
                <SelectItem value={OTHER_HOURS}>Otro horario…</SelectItem>
              </SelectContent>
            </Select>

            {shift && kitchens.length > 0 ? (
              <Select
                value={
                  kitchens.some((kitchen) => kitchen.id === shift.kitchenStationId)
                    ? shift.kitchenStationId!
                    : NO_KITCHEN
                }
                onValueChange={(value) => onPickKitchen(shift, value === NO_KITCHEN ? null : value)}
                disabled={disabled}
              >
                <SelectTrigger aria-label={`Cocina de ${person.fullName}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_KITCHEN}>Sin cocina</SelectItem>
                  {kitchens.map((kitchen) => (
                    <SelectItem key={kitchen.id} value={kitchen.id}>
                      {kitchen.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
        ))}
      </div>
    </li>
  );
}
