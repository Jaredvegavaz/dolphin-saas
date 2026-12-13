"use client";

import { CalendarClock, CalendarPlus, Trash2 } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusPill,
} from "@dolphin/ui";
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";
import {
  SHIFT_ASSIGNMENT_STATUSES,
  type ShiftAssignmentStatusValue,
} from "@/schemas/hr";
import type { ShiftAssignmentDto } from "./types";

const ASSIGNMENT_STATUS_LABELS: Record<ShiftAssignmentStatusValue, string> = {
  SCHEDULED: "Programado",
  CONFIRMED: "Confirmado",
  COMPLETED: "Completado",
  NO_SHOW: "Falta",
  CANCELLED: "Cancelado",
};

function getAssignmentBadgeVariant(status: ShiftAssignmentStatusValue) {
  switch (status) {
    case "COMPLETED":
      return "available";
    case "CONFIRMED":
      return "occupied";
    case "SCHEDULED":
      return "neutral";
    case "NO_SHOW":
    case "CANCELLED":
      return "danger";
  }
}

export function ShiftAssignmentsSection({
  assignments,
  timezone,
  canManageTeam,
  busyId,
  onOpenAssign,
  onStatusChange,
  onRequestDelete,
}: {
  assignments: ShiftAssignmentDto[];
  timezone: string;
  canManageTeam: boolean;
  busyId: string | null;
  onOpenAssign: () => void;
  onStatusChange: (
    assignment: ShiftAssignmentDto,
    status: ShiftAssignmentStatusValue,
  ) => void;
  onRequestDelete: (assignment: ShiftAssignmentDto) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            Turnos asignados
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Programación individual vinculada al reloj checador por fecha.
          </p>
        </div>
        {canManageTeam ? (
          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={onOpenAssign}
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.hr.schedules.addSchedule}</span>
          </Button>
        ) : null}
      </div>

      {assignments.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" aria-hidden="true" />}
          title={esMxMessages.hr.schedules.empty}
          description="Asigna un turno a tus colaboradores para calcular su jornada esperada."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {assignments.map((item) => (
            <GlassPanel
              key={item.id}
              plane={1}
              radius="card"
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {item.employeeName}
                  </span>
                  <StatusPill variant={getAssignmentBadgeVariant(item.status)}>
                    {ASSIGNMENT_STATUS_LABELS[item.status]}
                  </StatusPill>
                  <Badge variant="neutral" size="sm">
                    {POS_ROLE_LABELS[item.employeePosRole]}
                  </Badge>
                  {item.scheduleName ? (
                    <Badge variant="occupied" size="sm">
                      {item.scheduleName}
                    </Badge>
                  ) : null}
                </div>
                <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                  {item.shiftDateIso.slice(0, 10)} · {item.locationName} ·{" "}
                  {formatDateInTimezone(item.startsAtIso, timezone, {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}
                  {" – "}
                  {formatDateInTimezone(item.endsAtIso, timezone, {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}{" "}
                  · Descanso {item.unpaidBreakMinutes} min
                </p>
              </div>

              {canManageTeam ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={item.status}
                    onValueChange={(val) =>
                      onStatusChange(item, val as ShiftAssignmentStatusValue)
                    }
                    disabled={busyId === item.id}
                  >
                    <SelectTrigger
                      aria-label={`Estado del turno de ${item.employeeName}`}
                      className="w-40"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SHIFT_ASSIGNMENT_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {ASSIGNMENT_STATUS_LABELS[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Eliminar turno de ${item.employeeName}`}
                    onClick={() => onRequestDelete(item)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </GlassPanel>
          ))}
        </div>
      )}
    </section>
  );
}
