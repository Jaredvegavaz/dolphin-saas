"use client";

import { PauseCircle, Pencil, PlayCircle, Trash2 } from "lucide-react";
import { Badge, Button, GlassPanel, StatusPill } from "@dolphin/ui";
import {
  computeNetScheduledMinutes,
  DAY_OF_WEEK_ITEMS,
  formatMinutesAsHours,
} from "@/schemas/hr";
import type { ShiftScheduleDto } from "./types";

const DAY_SHORT_MAP = new Map<number, string>(
  DAY_OF_WEEK_ITEMS.map((d) => [d.value, d.shortLabel]),
);

export function ScheduleTemplateCard({
  schedule,
  canManageTeam,
  isBusy,
  onEdit,
  onToggle,
  onDelete,
}: {
  schedule: ShiftScheduleDto;
  canManageTeam: boolean;
  isBusy: boolean;
  onEdit: (sched: ShiftScheduleDto) => void;
  onToggle: (sched: ShiftScheduleDto) => void;
  onDelete: (sched: ShiftScheduleDto) => void;
}) {
  const netMin = computeNetScheduledMinutes(
    schedule.startTimeHHMM,
    schedule.endTimeHHMM,
    schedule.unpaidBreakMinutes,
  );

  return (
    <GlassPanel
      plane={1}
      radius="card"
      className="flex flex-col justify-between gap-3 p-4"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            {schedule.name}
          </h3>
          <StatusPill variant={schedule.isActive ? "available" : "neutral"}>
            {schedule.isActive ? "Activo" : "Pausado"}
          </StatusPill>
        </div>
        <p className="mt-1 tabular-nums text-xs text-[var(--ink-secondary)]">
          {schedule.locationName} · {schedule.startTimeHHMM} –{" "}
          {schedule.endTimeHHMM} · Descanso {schedule.unpaidBreakMinutes} min (
          {formatMinutesAsHours(netMin)} netas)
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {schedule.daysOfWeek.map((d) => (
          <Badge key={d} variant="occupied" size="sm">
            {DAY_SHORT_MAP.get(d) ?? String(d)}
          </Badge>
        ))}
      </div>

      {canManageTeam ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={() => onEdit(schedule)}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Editar</span>
          </Button>
          <Button
            type="button"
            variant="glass"
            size="sm"
            loading={isBusy}
            onClick={() => onToggle(schedule)}
          >
            {schedule.isActive ? (
              <PauseCircle className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{schedule.isActive ? "Pausar" : "Activar"}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDelete(schedule)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Eliminar</span>
          </Button>
        </div>
      ) : null}
    </GlassPanel>
  );
}
