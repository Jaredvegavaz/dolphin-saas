"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  PillBar,
  PinPad,
} from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { describeElapsed } from "@/lib/elapsed";
import { esMxMessages } from "@/lib/i18n";
import { formatClock, formatWorkDay } from "./format";
import type { KioskEmployeeDto } from "./types";

/** The next person must not find the name of the previous one still open. */
const IDLE_CLOSE_MS = 45_000;
const BREAK_PRESETS = ["0", "15", "30", "45", "60"] as const;

export interface KioskPunch {
  pin: string;
  notes: string;
  breakMinutes: number;
}

interface KioskPinDialogProps {
  employee: KioskEmployeeDto;
  timezone: string;
  nowMs: number;
  /** Returns what went wrong, or null when it was registered. */
  onSubmit: (punch: KioskPunch) => Promise<string | null>;
  onClose: () => void;
}

/** One person, one PIN and one button that says exactly what it does. */
export function KioskPinDialog({
  employee,
  timezone,
  nowMs,
  onSubmit,
  onClose,
}: KioskPinDialogProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string>();
  const [notes, setNotes] = useState("");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [submitting, setSubmitting] = useState(false);
  const { openAttendance, missedExitAtIso, todayShift } = employee;
  const action = openAttendance ? "Registrar salida" : "Registrar entrada";

  useEffect(() => {
    if (submitting) return;
    const timer = setTimeout(onClose, IDLE_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [pin, notes, breakMinutes, submitting, onClose]);

  async function submit(submittedPin: string) {
    setSubmitting(true);
    setError(undefined);
    const minutes = Number.parseInt(breakMinutes, 10);
    const problem = await onSubmit({
      pin: submittedPin,
      notes,
      breakMinutes: Number.isFinite(minutes) ? minutes : 0,
    });
    setSubmitting(false);
    if (problem) {
      setError(problem);
      setPin("");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{employee.fullName}</DialogTitle>
          <DialogDescription>
            {openAttendance
              ? `Entraste a las ${formatClock(openAttendance.checkInAtIso, timezone)}, llevas ${describeElapsed(openAttendance.checkInAtIso, nowMs)}.`
              : todayShift
                ? `Tu turno es de ${formatClock(todayShift.startsAtIso, timezone)} a ${formatClock(todayShift.endsAtIso, timezone)}`
                : "Escribe tu PIN para registrar tu entrada."}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col gap-5">
          {missedExitAtIso ? (
            <p
              role="status"
              className="rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-4 py-3 text-sm text-[var(--ink-primary)]"
            >
              No marcaste tu salida el {formatWorkDay(missedExitAtIso)}. Dile a tu gerente a qué
              hora saliste para que la anote.
            </p>
          ) : null}

          {openAttendance ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                ¿Cuántos minutos descansaste?
              </p>
              <PillBar
                aria-label="Minutos de descanso"
                value={breakMinutes}
                onValueChange={setBreakMinutes}
                items={BREAK_PRESETS.map((minutes) => ({ id: minutes, label: minutes }))}
              />
            </div>
          ) : null}

          <PinPad
            plain
            value={pin}
            onValueChange={(next) => {
              setPin(next);
              setError(undefined);
            }}
            onComplete={(submittedPin) => void submit(submittedPin)}
            loading={submitting}
            error={error}
            submitLabel={action}
            clearLabel={esMxMessages.pinPad.clear}
            backspaceLabel={esMxMessages.pinPad.backspace}
          />

          <MoreOptions
            title="Agregar una nota"
            hint={openAttendance ? "O escribir otro descanso" : "Por ejemplo, cubres a alguien"}
          >
            <div className="flex flex-col gap-3">
              {openAttendance ? (
                <FormField label="Minutos de descanso">
                  <Input
                    type="number"
                    min={0}
                    max={120}
                    value={breakMinutes}
                    onChange={(event) => setBreakMinutes(event.target.value)}
                  />
                </FormField>
              ) : null}
              <FormField label="Nota">
                <Input
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={240}
                  disabled={submitting}
                />
              </FormField>
            </div>
          </MoreOptions>
        </div>
      </DialogContent>
    </Dialog>
  );
}
