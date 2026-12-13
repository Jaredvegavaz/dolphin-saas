"use client";

import { CheckCircle2, Coffee, UserCheck } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import {
  Avatar,
  AvatarFallback,
  Button,
  EmptyState,
  FormField,
  GlassPanel,
  Input,
  PinPad,
  StatusPill,
} from "@dolphin/ui";
import { esMxMessages, getInitials, POS_ROLE_LABELS } from "@/lib/i18n";
import { formatElapsedCompact } from "./KioskEmployeeBoard";
import type { KioskEmployeeDto } from "./types";

const BREAK_PRESETS = [0, 15, 30, 45, 60] as const;

export function KioskPinPanel({
  selectedEmployee,
  timezone,
  nowMs,
  lastBanner,
  breakMinutes,
  notes,
  pin,
  pinError,
  submitting,
  onBreakMinutesChange,
  onNotesChange,
  onPinChange,
  onPinComplete,
}: {
  selectedEmployee: KioskEmployeeDto | null;
  timezone: string;
  nowMs: number;
  lastBanner: string | null;
  breakMinutes: string;
  notes: string;
  pin: string;
  pinError: string | undefined;
  submitting: boolean;
  onBreakMinutesChange: (next: string) => void;
  onNotesChange: (next: string) => void;
  onPinChange: (next: string) => void;
  onPinComplete: (submittedPin: string) => void;
}) {
  return (
    <GlassPanel
      plane={2}
      radius="window"
      className="flex flex-col items-center justify-start gap-4 p-5 sm:p-6"
    >
      {lastBanner ? (
        <GlassPanel
          plane={1}
          radius="card"
          role="status"
          className="flex w-full items-center gap-3 border border-[var(--status-available)] bg-[var(--status-available-soft)] p-3.5 text-sm font-medium text-[var(--ink-primary)]"
        >
          <CheckCircle2
            className="h-5 w-5 shrink-0 text-[var(--status-available)]"
            aria-hidden="true"
          />
          <span>{lastBanner}</span>
        </GlassPanel>
      ) : null}

      {!selectedEmployee ? (
        <EmptyState
          icon={<UserCheck className="h-6 w-6" aria-hidden="true" />}
          title="Selecciona tu perfil"
          description="Toca tu tarjeta en el tablero para registrar entrada o salida con tu PIN."
        />
      ) : !selectedEmployee.hasPin ? (
        <EmptyState
          icon={<UserCheck className="h-6 w-6" aria-hidden="true" />}
          title={selectedEmployee.fullName}
          description="Este colaborador aún no tiene un PIN configurado. Pide a un administrador asignarlo en Equipo."
        />
      ) : (
        <div className="flex w-full max-w-sm flex-col items-center gap-4">
          <div className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar size="md">
                <AvatarFallback>
                  {getInitials(selectedEmployee.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-[var(--ink-primary)]">
                  {selectedEmployee.fullName}
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {POS_ROLE_LABELS[selectedEmployee.posRole]}
                  {selectedEmployee.badgeCode
                    ? ` · ${selectedEmployee.badgeCode}`
                    : ""}
                </p>
              </div>
            </div>
            <StatusPill
              variant={selectedEmployee.openAttendance ? "available" : "neutral"}
            >
              {selectedEmployee.openAttendance
                ? esMxMessages.hr.statuses.onShift
                : "Fuera"}
            </StatusPill>
          </div>

          {selectedEmployee.openAttendance ? (
            <div className="flex w-full flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-3.5">
              <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
                <span>
                  Entrada:{" "}
                  <strong className="tabular-nums text-[var(--ink-primary)]">
                    {formatDateInTimezone(
                      selectedEmployee.openAttendance.checkInAtIso,
                      timezone,
                      { hour: "2-digit", minute: "2-digit", hour12: false },
                    )}
                  </strong>
                </span>
                <span className="tabular-nums font-medium text-[var(--accent-secondary)]">
                  Transcurrido:{" "}
                  {formatElapsedCompact(
                    selectedEmployee.openAttendance.checkInAtIso,
                    nowMs,
                  )}
                </span>
              </div>

              <FormField label="Minutos de descanso (0–120)">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {BREAK_PRESETS.map((preset) => (
                      <Button
                        key={preset}
                        type="button"
                        size="sm"
                        variant={
                          breakMinutes === String(preset) ? "brand" : "glass"
                        }
                        onClick={() => onBreakMinutesChange(String(preset))}
                        className="min-h-11 px-3 tabular-nums"
                      >
                        <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{preset}m</span>
                      </Button>
                    ))}
                  </div>
                  <Input
                    type="number"
                    min={0}
                    max={120}
                    value={breakMinutes}
                    onChange={(e) => onBreakMinutesChange(e.target.value)}
                    className="tabular-nums"
                    aria-label="Minutos de descanso personalizados"
                  />
                </div>
              </FormField>
            </div>
          ) : selectedEmployee.todayShift ? (
            <div className="flex w-full items-center justify-between rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--accent-secondary-soft)] px-3.5 py-2.5 text-xs text-[var(--ink-primary)]">
              <span>
                Turno hoy:{" "}
                <strong>
                  {selectedEmployee.todayShift.scheduleName ?? "Asignado"}
                </strong>
              </span>
              <span className="tabular-nums font-semibold">
                {formatDateInTimezone(
                  selectedEmployee.todayShift.startsAtIso,
                  timezone,
                  { hour: "2-digit", minute: "2-digit", hour12: false },
                )}
                {" – "}
                {formatDateInTimezone(
                  selectedEmployee.todayShift.endsAtIso,
                  timezone,
                  { hour: "2-digit", minute: "2-digit", hour12: false },
                )}
              </span>
            </div>
          ) : null}

          <FormField label={esMxMessages.hr.kiosk.notes} className="w-full">
            <Input
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="Ej. Apoyo en barra o cobertura de turno"
              maxLength={240}
              disabled={submitting}
            />
          </FormField>

          <PinPad
            value={pin}
            onValueChange={onPinChange}
            onComplete={onPinComplete}
            loading={submitting}
            error={pinError}
            title={
              selectedEmployee.openAttendance
                ? esMxMessages.hr.kiosk.clockOut
                : esMxMessages.hr.kiosk.clockIn
            }
            subtitle={esMxMessages.hr.kiosk.enterPin}
            submitLabel={
              selectedEmployee.openAttendance
                ? esMxMessages.hr.kiosk.clockOut
                : esMxMessages.hr.kiosk.clockIn
            }
            clearLabel={esMxMessages.pinPad.clear}
            backspaceLabel={esMxMessages.pinPad.backspace}
          />
        </div>
      )}
    </GlassPanel>
  );
}
