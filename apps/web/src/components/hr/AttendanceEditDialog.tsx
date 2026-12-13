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
  Textarea,
  toast,
} from "@dolphin/ui";
import { computeAttendanceSplit, formatDateInTimezone } from "@dolphin/domain";
import {
  forceCheckoutAttendanceAction,
  updateAttendanceDraftAction,
} from "@/actions/hr-attendance";
import { refuseAttendanceAction } from "@/actions/hr-attendance-approvals";
import { formatMinutesAsHours } from "@/schemas/hr";
import type { AttendanceRowDto } from "./types";

export type AttendanceDialogMode = "edit" | "forceCheckout" | "refuse";

export interface AttendanceEditDialogProps {
  record: AttendanceRowDto | null;
  mode: AttendanceDialogMode;
  timezone: string;
  onClose: () => void;
  onUpdated: (row: AttendanceRowDto) => void;
}

export function AttendanceEditDialog({
  record,
  mode,
  timezone,
  onClose,
  onUpdated,
}: AttendanceEditDialogProps) {
  if (!record) return null;

  const title =
    mode === "forceCheckout"
      ? "Cierre automático de turno olvidado"
      : mode === "refuse"
        ? "Rechazar asistencia"
        : "Editar descanso y notas";

  const description =
    mode === "forceCheckout"
      ? `${record.employeeName} · Entrada ${formatDateInTimezone(record.checkInAtIso, timezone, { hour: "2-digit", minute: "2-digit", hour12: false })}`
      : `${record.employeeName} · ${record.locationName}`;

  return (
    <Dialog open={Boolean(record)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <AttendanceEditForm
          key={`${record?.id ?? "none"}-${mode}`}
          record={record}
          mode={mode}
          timezone={timezone}
          onClose={onClose}
          onUpdated={onUpdated}
        />
      </DialogContent>
    </Dialog>
  );
}

function AttendanceEditForm({
  record,
  mode,
  timezone,
  onClose,
  onUpdated,
}: {
  record: AttendanceRowDto;
  mode: AttendanceDialogMode;
  timezone: string;
  onClose: () => void;
  onUpdated: (row: AttendanceRowDto) => void;
}) {
  const [breakMinutes, setBreakMinutes] = useState(() =>
    String(record.breakMinutes),
  );
  const [notes, setNotes] = useState(() =>
    mode === "refuse" ? "" : (record.notes ?? ""),
  );
  const [checkoutTime, setCheckoutTime] = useState(() =>
    mode === "forceCheckout"
      ? formatDateInTimezone(new Date(), timezone, {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : "",
  );
  const [submitting, setSubmitting] = useState(false);

  const previewSplit = (() => {
    if (mode !== "edit" || !record.checkOutAtIso) return null;
    const parsedBreak = Number.parseInt(breakMinutes, 10);
    if (!Number.isFinite(parsedBreak) || parsedBreak < 0) return null;
    try {
      return computeAttendanceSplit({
        checkInAt: record.checkInAtIso,
        checkOutAt: record.checkOutAtIso,
        breakMinutes: parsedBreak,
        scheduledMinutes: record.scheduledMinutes,
      });
    } catch {
      return null;
    }
  })();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      if (mode === "forceCheckout") {
        let checkOutAtIso: string | undefined;
        if (checkoutTime && /^([01]\d|2[0-3]):([0-5]\d)$/.test(checkoutTime)) {
          const baseCheckIn = new Date(record.checkInAtIso);
          const [h, m] = checkoutTime
            .split(":")
            .map((v) => Number.parseInt(v, 10));
          const candidate = new Date(baseCheckIn);
          candidate.setHours(h ?? 0, m ?? 0, 0, 0);
          if (candidate.getTime() <= baseCheckIn.getTime()) {
            candidate.setDate(candidate.getDate() + 1);
          }
          checkOutAtIso = candidate.toISOString();
        }
        const res = await forceCheckoutAttendanceAction({
          attendanceId: record.id,
          checkOutAtIso,
          breakMinutes: Number.parseInt(breakMinutes, 10) || 0,
          notes,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Salida automática registrada (AUTO_CHECKOUT)");
        onUpdated(res.data);
        onClose();
        return;
      }

      if (mode === "refuse") {
        const res = await refuseAttendanceAction({
          attendanceId: record.id,
          notes,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Asistencia marcada como rechazada");
        onUpdated(res.data);
        onClose();
        return;
      }

      const res = await updateAttendanceDraftAction({
        attendanceId: record.id,
        breakMinutes: Number.parseInt(breakMinutes, 10) || 0,
        notes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Registro de asistencia actualizado");
      onUpdated(res.data);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      {mode === "forceCheckout" ? (
        <FormField label="Hora de salida estimada" required>
          <Input
            type="time"
            value={checkoutTime}
            onChange={(e) => setCheckoutTime(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>
      ) : null}

      {mode !== "refuse" && (record.checkOutAtIso || mode === "forceCheckout") ? (
        <FormField label="Minutos de descanso" required>
          <Input
            type="number"
            min={0}
            max={240}
            value={breakMinutes}
            onChange={(e) => setBreakMinutes(e.target.value)}
            disabled={submitting}
            className="tabular-nums"
          />
        </FormField>
      ) : null}

      {previewSplit ? (
        <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-center text-xs">
          <div>
            <p className="text-[var(--ink-secondary)]">Trabajado</p>
            <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
              {formatMinutesAsHours(previewSplit.workedMinutes)}
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-secondary)]">Regulares</p>
            <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
              {formatMinutesAsHours(previewSplit.regularMinutes)}
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-secondary)]">Extra</p>
            <p className="tabular-nums text-sm font-semibold text-[var(--accent-primary)]">
              {formatMinutesAsHours(previewSplit.overtimeMinutes)}
            </p>
          </div>
        </div>
      ) : null}

      <FormField
        label={mode === "refuse" ? "Motivo del rechazo" : "Notas de revisión"}
        required={mode === "refuse"}
      >
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            mode === "refuse"
              ? "Ej. Entrada duplicada o horario fuera de turno autorizado"
              : "Notas opcionales del turno..."
          }
          maxLength={240}
          rows={3}
          disabled={submitting}
        />
      </FormField>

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
          variant={mode === "refuse" ? "danger" : "primary"}
          loading={submitting}
        >
          {mode === "forceCheckout"
            ? "Cerrar turno (Auto)"
            : mode === "refuse"
              ? "Confirmar rechazo"
              : "Guardar cambios"}
        </Button>
      </DialogFooter>
    </form>
  );
}
