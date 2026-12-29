"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { SHIFT_ASSIGNMENT_STATUSES, type ShiftAssignmentStatusValue } from "@/schemas/hr";
import { formatClock, formatWorkDay } from "./format";
import type { ShiftAssignmentDto } from "./types";

export const SHIFT_STATUS_LABELS: Record<ShiftAssignmentStatusValue, string> = {
  SCHEDULED: "Programado",
  CONFIRMED: "Confirmado",
  COMPLETED: "Terminado",
  NO_SHOW: "Faltó",
  CANCELLED: "Cancelado",
};

/** The shift of one person on one day: how it went, or take it off. */
export function ShiftDialog({
  shift,
  timezone,
  canManageTeam,
  busy,
  onClose,
  onStatusChange,
  onDelete,
}: {
  shift: ShiftAssignmentDto | null;
  timezone: string;
  canManageTeam: boolean;
  busy: boolean;
  onClose: () => void;
  onStatusChange: (shift: ShiftAssignmentDto, status: ShiftAssignmentStatusValue) => void;
  onDelete: (shift: ShiftAssignmentDto) => void;
}) {
  if (!shift) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{shift.employeeName}</DialogTitle>
          <DialogDescription className="tabular-nums">
            {formatWorkDay(shift.shiftDateIso)}, de {formatClock(shift.startsAtIso, timezone)} a{" "}
            {formatClock(shift.endsAtIso, timezone)}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          <FormField label="¿Cómo va?">
            <Select
              value={shift.status}
              disabled={!canManageTeam || busy}
              onValueChange={(value) =>
                onStatusChange(shift, value as ShiftAssignmentStatusValue)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SHIFT_ASSIGNMENT_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {SHIFT_STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <DialogFooter className="mt-4">
          {canManageTeam ? (
            <Button
              type="button"
              variant="ghost"
              className="text-[var(--status-danger)]"
              onClick={() => onDelete(shift)}
            >
              Eliminar turno
            </Button>
          ) : null}
          <Button type="button" variant="glass" onClick={onClose}>
            Listo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
