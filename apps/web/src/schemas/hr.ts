import { getTimezoneOffsetMs } from "@dolphin/domain";
import { z } from "zod";
import { PIN_REGEX } from "./onboarding";

export const ATTENDANCE_RECORD_STATES = ["OPEN", "DRAFT", "VALIDATED", "REFUSED"] as const;
export type AttendanceRecordStateValue = (typeof ATTENDANCE_RECORD_STATES)[number];

export const SHIFT_ASSIGNMENT_STATUSES = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
] as const;
export type ShiftAssignmentStatusValue = (typeof SHIFT_ASSIGNMENT_STATUSES)[number];

export const DAY_OF_WEEK_ITEMS = [
  { value: 1, shortLabel: "Lun", label: "Lunes" },
  { value: 2, shortLabel: "Mar", label: "Martes" },
  { value: 3, shortLabel: "Mié", label: "Miércoles" },
  { value: 4, shortLabel: "Jue", label: "Jueves" },
  { value: 5, shortLabel: "Vie", label: "Viernes" },
  { value: 6, shortLabel: "Sáb", label: "Sábado" },
  { value: 0, shortLabel: "Dom", label: "Domingo" },
] as const;

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const optionalNotesSchema = z
  .string()
  .trim()
  .max(240, "Las notas no deben exceder 240 caracteres")
  .optional()
  .or(z.literal(""));

const breakMinutes240Schema = z.coerce
  .number()
  .int("Ingresa minutos enteros")
  .min(0, "El descanso mínimo es 0 minutos")
  .max(240, "El descanso máximo es 240 minutos");

const unpaidBreakSchema = z.coerce
  .number()
  .int("Ingresa minutos enteros")
  .min(0, "Mínimo 0 minutos")
  .max(180, "Máximo 180 minutos")
  .default(30);

const requiredAttendanceId = z.string().trim().min(1, "Asistencia requerida");
const requiredEmployeeId = z.string().trim().min(1, "Selecciona un colaborador");
const requiredLocationId = z.string().trim().min(1, "Selecciona una sucursal");

export const hrPinSchema = z
  .string()
  .trim()
  .regex(PIN_REGEX, "El PIN debe tener entre 4 y 6 dígitos numéricos");

export const isoDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Fecha inválida (usa formato YYYY-MM-DD)");

export const hhmmTimeSchema = z
  .string()
  .trim()
  .regex(HHMM_REGEX, "Hora inválida (usa formato HH:MM)");

export const clockInEmployeeSchema = z.object({
  employeeId: requiredEmployeeId,
  locationId: z.string().trim().min(1, "Sucursal requerida"),
  pin: hrPinSchema,
  notes: optionalNotesSchema,
});
export type ClockInEmployeeInput = z.infer<typeof clockInEmployeeSchema>;

export const clockOutEmployeeSchema = z.object({
  employeeId: requiredEmployeeId,
  locationId: z.string().trim().min(1, "Sucursal requerida"),
  pin: hrPinSchema,
  breakMinutes: z.coerce
    .number()
    .int("Ingresa minutos enteros")
    .min(0, "El descanso mínimo es 0 minutos")
    .max(120, "El descanso en reloj checador no puede exceder 120 minutos")
    .default(0),
  notes: optionalNotesSchema,
});
export type ClockOutEmployeeInput = z.infer<typeof clockOutEmployeeSchema>;

export const attendanceFilterSchema = z
  .object({
    dateFrom: isoDateSchema,
    dateTo: isoDateSchema,
    locationId: z.string().trim().optional(),
    state: z.enum(["ALL", ...ATTENDANCE_RECORD_STATES]).default("ALL"),
  })
  .refine((data) => data.dateFrom <= data.dateTo, {
    message: "La fecha inicial debe ser menor o igual a la fecha final",
    path: ["dateTo"],
  });
export type AttendanceFilterInput = z.infer<typeof attendanceFilterSchema>;

export const updateAttendanceDraftSchema = z.object({
  attendanceId: requiredAttendanceId,
  breakMinutes: breakMinutes240Schema,
  notes: optionalNotesSchema,
});
export type UpdateAttendanceDraftInput = z.infer<typeof updateAttendanceDraftSchema>;

export const forceCheckoutAttendanceSchema = z.object({
  attendanceId: requiredAttendanceId,
  checkOutAtIso: z.string().datetime().optional(),
  breakMinutes: breakMinutes240Schema.default(0),
  notes: optionalNotesSchema,
});
export type ForceCheckoutAttendanceInput = z.infer<typeof forceCheckoutAttendanceSchema>;

export const validateAttendanceSchema = z.object({
  attendanceId: requiredAttendanceId,
  breakMinutes: breakMinutes240Schema.optional(),
  notes: optionalNotesSchema,
});
export type ValidateAttendanceInput = z.infer<typeof validateAttendanceSchema>;

export const bulkValidateAttendanceSchema = z.object({
  attendanceIds: z
    .array(z.string().trim().min(1))
    .min(1, "Selecciona al menos un registro para validar")
    .max(200, "Máximo 200 registros por lote"),
});
export type BulkValidateAttendanceInput = z.infer<typeof bulkValidateAttendanceSchema>;

export const refuseAttendanceSchema = z.object({
  attendanceId: requiredAttendanceId,
  notes: z
    .string()
    .trim()
    .min(3, "Indica el motivo del rechazo (mínimo 3 caracteres)")
    .max(240, "Las notas no deben exceder 240 caracteres"),
});
export type RefuseAttendanceInput = z.infer<typeof refuseAttendanceSchema>;

function hasDistinctShiftTimes(data: { startTimeHHMM: string; endTimeHHMM: string }) {
  return data.startTimeHHMM !== data.endTimeHHMM;
}

function hasValidUnpaidBreak(data: {
  startTimeHHMM: string;
  endTimeHHMM: string;
  unpaidBreakMinutes: number;
}) {
  return computeShiftDurationMinutes(data.startTimeHHMM, data.endTimeHHMM) > data.unpaidBreakMinutes;
}

const SHIFT_TIME_REFINE = {
  message: "La hora de salida debe ser distinta a la hora de entrada",
  path: ["endTimeHHMM"],
};

const SHIFT_BREAK_REFINE = {
  message: "El descanso no puede ser mayor o igual a la duración del turno",
  path: ["unpaidBreakMinutes"],
};

export const shiftScheduleUpsertSchema = z
  .object({
    scheduleId: z.string().trim().min(1).optional(),
    locationId: requiredLocationId,
    name: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres")
      .max(60, "El nombre no debe exceder 60 caracteres"),
    startTimeHHMM: hhmmTimeSchema,
    endTimeHHMM: hhmmTimeSchema,
    unpaidBreakMinutes: unpaidBreakSchema,
    daysOfWeek: z
      .array(z.number().int().min(0).max(6))
      .min(1, "Selecciona al menos un día de la semana")
      .transform((days) => Array.from(new Set(days)).sort((a, b) => a - b)),
    isActive: z.boolean().default(true),
  })
  .refine(hasDistinctShiftTimes, SHIFT_TIME_REFINE)
  .refine(hasValidUnpaidBreak, SHIFT_BREAK_REFINE);
export type ShiftScheduleUpsertInput = z.infer<typeof shiftScheduleUpsertSchema>;

export const toggleShiftScheduleSchema = z.object({
  scheduleId: z.string().trim().min(1),
  isActive: z.boolean(),
});
export type ToggleShiftScheduleInput = z.infer<typeof toggleShiftScheduleSchema>;

export const deleteShiftScheduleSchema = z.object({
  scheduleId: z.string().trim().min(1),
});
export type DeleteShiftScheduleInput = z.infer<typeof deleteShiftScheduleSchema>;

export const createShiftAssignmentSchema = z
  .object({
    locationId: requiredLocationId,
    employeeId: requiredEmployeeId,
    scheduleId: z.string().trim().optional().or(z.literal("")),
    shiftDate: isoDateSchema,
    startTimeHHMM: hhmmTimeSchema,
    endTimeHHMM: hhmmTimeSchema,
    unpaidBreakMinutes: unpaidBreakSchema,
  })
  .refine(hasDistinctShiftTimes, SHIFT_TIME_REFINE)
  .refine(hasValidUnpaidBreak, SHIFT_BREAK_REFINE);
export type CreateShiftAssignmentInput = z.infer<typeof createShiftAssignmentSchema>;

export const updateShiftAssignmentStatusSchema = z.object({
  assignmentId: z.string().trim().min(1),
  status: z.enum(SHIFT_ASSIGNMENT_STATUSES),
});
export type UpdateShiftAssignmentStatusInput = z.infer<typeof updateShiftAssignmentStatusSchema>;

export const deleteShiftAssignmentSchema = z.object({
  assignmentId: z.string().trim().min(1),
});
export type DeleteShiftAssignmentInput = z.infer<typeof deleteShiftAssignmentSchema>;

export const payrollEmployeeMetadataSchema = z.object({
  employeeId: z.string().trim().min(1),
  rfc: z.string().trim().max(13, "RFC máximo 13 caracteres").optional(),
  curp: z.string().trim().max(18, "CURP máximo 18 caracteres").optional(),
  nss: z.string().trim().max(11, "NSS máximo 11 dígitos").optional(),
});

export const payrollPreviewSchema = z
  .object({
    periodStart: isoDateSchema,
    periodEnd: isoDateSchema,
    locationId: z.string().trim().optional(),
    onlyValidated: z.boolean().default(true),
    overtimeMultiplier: z.coerce
      .number()
      .min(1, "El multiplicador mínimo es 1x")
      .max(4, "El multiplicador máximo es 4x")
      .default(2),
  })
  .refine((data) => data.periodStart <= data.periodEnd, {
    message: "La fecha inicial debe ser menor o igual a la fecha final",
    path: ["periodEnd"],
  });
export type PayrollPreviewInput = z.infer<typeof payrollPreviewSchema>;

export const exportPayrollBatchSchema = payrollPreviewSchema.safeExtend({
  includeBom: z.boolean().default(true),
  employeeMetadata: z.array(payrollEmployeeMetadataSchema).optional(),
});
export type ExportPayrollBatchInput = z.infer<typeof exportPayrollBatchSchema>;

export const updateEmployeeHourlyRateSchema = z.object({
  employeeId: z.string().trim().min(1, "Empleado requerido"),
  hourlyRatePesos: z.coerce
    .number()
    .min(0, "La tarifa por hora no puede ser negativa")
    .max(50000, "La tarifa por hora no debe exceder $50,000 MXN"),
});
export type UpdateEmployeeHourlyRateInput = z.infer<typeof updateEmployeeHourlyRateSchema>;

export function parseHHMMToMinutes(hhmm: string): number {
  const match = HHMM_REGEX.exec(hhmm.trim());
  if (!match) throw new Error(`Hora inválida: "${hhmm}"`);
  return Number.parseInt(match[1] ?? "0", 10) * 60 + Number.parseInt(match[2] ?? "0", 10);
}

export function computeShiftDurationMinutes(startHHMM: string, endHHMM: string): number {
  const start = parseHHMMToMinutes(startHHMM);
  const end = parseHHMMToMinutes(endHHMM);
  if (end > start) return end - start;
  if (end < start) return 1440 - start + end;
  return 0;
}

export function computeNetScheduledMinutes(
  startHHMM: string,
  endHHMM: string,
  unpaidBreakMinutes: number,
): number {
  return Math.max(0, computeShiftDurationMinutes(startHHMM, endHHMM) - Math.max(0, unpaidBreakMinutes));
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map((v) => Number.parseInt(v, 10));
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days));
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${month}-${day}`;
}

export function zonedWallClockToUtc(isoDate: string, hhmm: string, timeZone: string): Date {
  const [y, m, d] = isoDate.split("-").map((v) => Number.parseInt(v, 10));
  const totalMin = parseHHMMToMinutes(hhmm);
  const wallAsUtc = Date.UTC(
    y ?? 2026,
    (m ?? 1) - 1,
    d ?? 1,
    Math.floor(totalMin / 60),
    totalMin % 60,
    0,
    0,
  );
  const offset1 = getTimezoneOffsetMs(new Date(wallAsUtc), timeZone);
  const offset2 = getTimezoneOffsetMs(new Date(wallAsUtc - offset1), timeZone);
  return new Date(wallAsUtc - offset2);
}

export function buildShiftDateTimeBounds(
  shiftDateStr: string,
  startHHMM: string,
  endHHMM: string,
  timeZone: string,
): { shiftDate: Date; startsAt: Date; endsAt: Date } {
  const shiftDate = new Date(`${shiftDateStr}T00:00:00.000Z`);
  const startsAt = zonedWallClockToUtc(shiftDateStr, startHHMM, timeZone);
  const endDateStr =
    parseHHMMToMinutes(endHHMM) <= parseHHMMToMinutes(startHHMM)
      ? addDaysToIsoDate(shiftDateStr, 1)
      : shiftDateStr;
  const endsAt = zonedWallClockToUtc(endDateStr, endHHMM, timeZone);
  return { shiftDate, startsAt, endsAt };
}

/** Worked time the way people say it: "8 h 15 min". */
export function describeMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function formatMinutesAsHours(minutes: number): string {
  return `${(Math.max(0, Math.round(minutes)) / 60).toFixed(2)} h`;
}
