"use client";

import { Check, ClockAlert, Pencil, XCircle } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import { Badge, Button, Checkbox, GlassPanel, StatusPill } from "@dolphin/ui";
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";
import { formatMinutesAsHours } from "@/schemas/hr";
import type { AttendanceDialogMode } from "./AttendanceEditDialog";
import type { AttendanceRowDto } from "./types";

const OUT_MODE_LABELS: Record<NonNullable<AttendanceRowDto["outMode"]>, string> = {
  KIOSK_PIN: "Reloj PIN",
  POS_TERMINAL: "Terminal POS",
  MANUAL: "Manual",
  AUTO_CHECKOUT: "Cierre automático",
};

function getBadgeVariant(state: AttendanceRowDto["state"]) {
  switch (state) {
    case "OPEN":
      return "occupied";
    case "DRAFT":
      return "warning";
    case "VALIDATED":
      return "available";
    case "REFUSED":
      return "danger";
  }
}

function getStateLabel(state: AttendanceRowDto["state"]) {
  switch (state) {
    case "OPEN":
      return esMxMessages.hr.statuses.onShift;
    case "DRAFT":
      return esMxMessages.hr.statuses.pending;
    case "VALIDATED":
      return esMxMessages.hr.statuses.validated;
    case "REFUSED":
      return esMxMessages.hr.statuses.rejected;
  }
}

export function AttendanceRowCard({
  row,
  activeTimezone,
  canManageTeam,
  isChecked,
  isBusy,
  onToggleSelect,
  onQuickValidate,
  onOpenDialog,
}: {
  row: AttendanceRowDto;
  activeTimezone: string;
  canManageTeam: boolean;
  isChecked: boolean;
  isBusy: boolean;
  onToggleSelect: (id: string, checked: boolean) => void;
  onQuickValidate: (row: AttendanceRowDto) => void;
  onOpenDialog: (row: AttendanceRowDto, mode: AttendanceDialogMode) => void;
}) {
  const isApprovable =
    row.checkOutAtIso !== null &&
    (row.state === "DRAFT" || row.state === "REFUSED");

  return (
    <GlassPanel
      plane={1}
      radius="card"
      className="flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center"
    >
      <div className="flex items-start gap-3">
        {canManageTeam && isApprovable ? (
          <div className="pt-1">
            <Checkbox
              checked={isChecked}
              onCheckedChange={(val) => onToggleSelect(row.id, Boolean(val))}
              aria-label={`Seleccionar asistencia de ${row.employeeName}`}
            />
          </div>
        ) : null}

        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[var(--ink-primary)]">
              {row.employeeName}
            </span>
            <StatusPill variant={getBadgeVariant(row.state)}>
              {getStateLabel(row.state)}
            </StatusPill>
            <Badge variant="neutral" size="sm">
              {POS_ROLE_LABELS[row.employeePosRole]}
            </Badge>
            {row.outMode === "AUTO_CHECKOUT" ? (
              <Badge variant="warning" size="sm">
                {OUT_MODE_LABELS[row.outMode]}
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
            <span className="tabular-nums">
              {row.workDateIso.slice(0, 10)} · {row.locationName}
            </span>
            <span className="tabular-nums">
              Entrada:{" "}
              <strong className="text-[var(--ink-primary)]">
                {formatDateInTimezone(row.checkInAtIso, activeTimezone, {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })}
              </strong>
            </span>
            <span className="tabular-nums">
              Salida:{" "}
              <strong className="text-[var(--ink-primary)]">
                {row.checkOutAtIso
                  ? formatDateInTimezone(row.checkOutAtIso, activeTimezone, {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    })
                  : "Pendiente"}
              </strong>
            </span>
            {row.shiftScheduleName ? (
              <span>Turno: {row.shiftScheduleName}</span>
            ) : null}
          </div>

          {row.notes ? (
            <p className="text-xs text-[var(--ink-muted)]">{row.notes}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
        <div className="grid grid-cols-4 gap-3 text-right text-xs">
          <div>
            <p className="text-[var(--ink-muted)]">Descanso</p>
            <p className="tabular-nums font-medium text-[var(--ink-primary)]">
              {row.breakMinutes} min
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-muted)]">Regulares</p>
            <p className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatMinutesAsHours(row.regularMinutes)}
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-muted)]">Extra</p>
            <p className="tabular-nums font-semibold text-[var(--accent-primary)]">
              {formatMinutesAsHours(row.overtimeMinutes)}
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-muted)]">Total</p>
            <p className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatMinutesAsHours(row.workedMinutes)}
            </p>
          </div>
        </div>

        {canManageTeam ? (
          <div className="flex flex-wrap items-center gap-2">
            {row.state === "OPEN" ? (
              <Button
                type="button"
                variant="brand"
                size="sm"
                onClick={() => onOpenDialog(row, "forceCheckout")}
              >
                <ClockAlert className="h-4 w-4" aria-hidden="true" />
                <span>Cerrar (Auto)</span>
              </Button>
            ) : null}

            {row.state !== "VALIDATED" ? (
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() => onOpenDialog(row, "edit")}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Editar</span>
              </Button>
            ) : null}

            {isApprovable ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={isBusy}
                onClick={() => onQuickValidate(row)}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.hr.approvals.approve}</span>
              </Button>
            ) : null}

            {row.checkOutAtIso && row.state !== "REFUSED" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenDialog(row, "refuse")}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.hr.approvals.reject}</span>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </GlassPanel>
  );
}
