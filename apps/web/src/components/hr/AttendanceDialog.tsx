"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { joinFacts } from "@/lib/text";
import { describeMinutes } from "@/schemas/hr";
import type { AttendanceDialogMode } from "./AttendanceEditDialog";
import { formatClock, formatWorkDay } from "./format";
import type { AttendanceRowDto } from "./types";

/** One day of one person: the hours, and the next thing to do with them. */
export function AttendanceDialog({
  record,
  timezone,
  missingExit,
  canManageTeam,
  saving,
  onClose,
  onApprove,
  onEdit,
}: {
  record: AttendanceRowDto | null;
  timezone: string;
  /** They clocked in another day and never clocked out. */
  missingExit: boolean;
  canManageTeam: boolean;
  saving: boolean;
  onClose: () => void;
  onApprove: (record: AttendanceRowDto) => void;
  onEdit: (record: AttendanceRowDto, mode: AttendanceDialogMode) => void;
}) {
  if (!record) return null;
  const isOpen = record.checkOutAtIso === null;
  const facts = [
    { label: "Entrada", value: formatClock(record.checkInAtIso, timezone) },
    {
      label: "Salida",
      value: record.checkOutAtIso
        ? formatClock(record.checkOutAtIso, timezone)
        : missingExit
          ? "No la registró"
          : "Sigue trabajando",
    },
    { label: "Descanso", value: isOpen ? null : describeMinutes(record.breakMinutes) },
    { label: "Trabajó", value: isOpen ? null : describeMinutes(record.workedMinutes) },
    {
      label: "Horas extra",
      value: record.overtimeMinutes > 0 ? describeMinutes(record.overtimeMinutes) : null,
    },
    { label: "Horario", value: record.shiftScheduleName },
    { label: "Notas", value: record.notes },
  ].filter((fact) => fact.value);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{record.employeeName}</DialogTitle>
          <DialogDescription>
            {joinFacts([
              formatWorkDay(record.workDateIso),
              record.outMode === "AUTO_CHECKOUT" ? "su salida la registró un gerente" : null,
              record.state === "VALIDATED" ? "aprobada" : null,
              record.state === "REFUSED" ? "rechazada" : null,
            ])}
          </DialogDescription>
        </DialogHeader>

        <dl className="mt-4 divide-y divide-[var(--border-subtle)] text-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-[var(--ink-secondary)]">{fact.label}</dt>
              <dd className="tabular-nums text-right font-medium text-[var(--ink-primary)]">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>

        {canManageTeam ? (
          <div className="mt-4 flex flex-col gap-4">
            {isOpen ? null : (
              <MoreOptions
                title={record.state === "VALIDATED" ? "Más opciones" : "¿Algo está mal?"}
                hint={
                  record.state === "VALIDATED" ? "Rechazarla" : "Corregir el descanso o rechazarla"
                }
              >
                <div className="flex flex-wrap gap-2">
                  {record.state === "VALIDATED" ? null : (
                    <Button type="button" variant="glass" onClick={() => onEdit(record, "edit")}>
                      Corregir
                    </Button>
                  )}
                  {record.state === "REFUSED" ? null : (
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-[var(--status-danger)]"
                      onClick={() => onEdit(record, "refuse")}
                    >
                      Rechazar
                    </Button>
                  )}
                </div>
              </MoreOptions>
            )}
            {isOpen ? (
              <DialogFooter>
                <Button
                  type="button"
                  variant="brand"
                  onClick={() => onEdit(record, "forceCheckout")}
                >
                  Olvidó registrar su salida
                </Button>
              </DialogFooter>
            ) : record.state === "VALIDATED" ? null : (
              <DialogFooter>
                <Button
                  type="button"
                  variant="primary"
                  loading={saving}
                  onClick={() => onApprove(record)}
                >
                  Aprobar
                </Button>
              </DialogFooter>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
