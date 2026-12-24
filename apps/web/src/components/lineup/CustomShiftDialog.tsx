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
} from "@dolphin/ui";
import type { LineupPerson, LineupShift } from "./types";

type ShiftTimes = Pick<LineupShift, "startTimeHHMM" | "endTimeHHMM">;

export function CustomShiftDialog({
  target,
  onClose,
  onSave,
}: {
  target: { person: LineupPerson; shift: LineupShift | null } | null;
  onClose: () => void;
  onSave: (times: ShiftTimes) => Promise<boolean>;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Otro horario</DialogTitle>
          <DialogDescription>{target?.person.fullName}</DialogDescription>
        </DialogHeader>
        {target ? <CustomShiftForm shift={target.shift} onClose={onClose} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function CustomShiftForm({
  shift,
  onClose,
  onSave,
}: {
  shift: LineupShift | null;
  onClose: () => void;
  onSave: (times: ShiftTimes) => Promise<boolean>;
}) {
  const [startTimeHHMM, setStartTimeHHMM] = useState(shift?.startTimeHHMM ?? "08:00");
  const [endTimeHHMM, setEndTimeHHMM] = useState(shift?.endTimeHHMM ?? "16:00");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const saved = await onSave({ startTimeHHMM, endTimeHHMM });
    setSaving(false);
    if (saved) onClose();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Entrada" required>
          <Input
            type="time"
            required
            value={startTimeHHMM}
            onChange={(event) => setStartTimeHHMM(event.target.value)}
            className="tabular-nums"
          />
        </FormField>
        <FormField label="Salida" required>
          <Input
            type="time"
            required
            value={endTimeHHMM}
            onChange={(event) => setEndTimeHHMM(event.target.value)}
            className="tabular-nums"
          />
        </FormField>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Guardar
        </Button>
      </DialogFooter>
    </form>
  );
}
