import Decimal from "decimal.js";
import { Cents, assertNonNegativeCents, normalizeZero } from "../money/index";

export const DEFAULT_DAILY_SCHEDULED_MINUTES = 480;
export const DEFAULT_OVERTIME_MULTIPLIER = 2;

export class AttendanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttendanceError";
    Object.setPrototypeOf(this, AttendanceError.prototype);
  }
}

export interface AttendanceSplitInput {
  checkInAt: Date | string;
  checkOutAt: Date | string;
  breakMinutes?: number;
  scheduledMinutes?: number | null;
}

export interface AttendanceSplitResult {
  totalMinutes: number;
  breakMinutes: number;
  workedMinutes: number;
  scheduledMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  regularHoursDecimal: string;
  overtimeHoursDecimal: string;
  workedHoursDecimal: string;
}

function toValidDate(value: Date | string, label: string): Date {
  const date = typeof value === "string" ? new Date(value) : value;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new AttendanceError(`Fecha inválida para ${label}`);
  }
  return date;
}

function minutesToHoursString(minutes: number): string {
  return new Decimal(minutes).div(60).toFixed(2);
}

/**
 * Splits worked time into regular and overtime minutes (defaulting to 480m / 8h
 * Mexican LFT daily shift when unscheduled), enforcing `0 <= breakMinutes < totalMinutes`.
 */
export function computeAttendanceSplit(input: AttendanceSplitInput): AttendanceSplitResult {
  const checkIn = toValidDate(input.checkInAt, "checkInAt");
  const checkOut = toValidDate(input.checkOutAt, "checkOutAt");

  const diffMs = checkOut.getTime() - checkIn.getTime();
  if (diffMs <= 0) {
    throw new AttendanceError("La hora de salida debe ser posterior a la hora de entrada");
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes <= 0) {
    throw new AttendanceError("La jornada registrada debe ser de al menos 1 minuto");
  }

  const breakMinutes = input.breakMinutes ?? 0;
  if (!Number.isSafeInteger(breakMinutes) || breakMinutes < 0 || breakMinutes >= totalMinutes) {
    throw new AttendanceError(
      `breakMinutes (${breakMinutes}) debe cumplir 0 <= breakMinutes < totalMinutes (${totalMinutes})`
    );
  }

  const scheduledMinutes =
    input.scheduledMinutes === undefined || input.scheduledMinutes === null
      ? DEFAULT_DAILY_SCHEDULED_MINUTES
      : input.scheduledMinutes;

  if (!Number.isSafeInteger(scheduledMinutes) || scheduledMinutes < 0) {
    throw new AttendanceError(
      `scheduledMinutes debe ser un entero no negativo, recibido ${scheduledMinutes}`
    );
  }

  const workedMinutes = normalizeZero(totalMinutes - breakMinutes);
  const regularMinutes = normalizeZero(Math.min(workedMinutes, scheduledMinutes));
  const overtimeMinutes = normalizeZero(Math.max(0, workedMinutes - scheduledMinutes));

  return {
    totalMinutes,
    breakMinutes,
    workedMinutes,
    scheduledMinutes,
    regularMinutes,
    overtimeMinutes,
    regularHoursDecimal: minutesToHoursString(regularMinutes),
    overtimeHoursDecimal: minutesToHoursString(overtimeMinutes),
    workedHoursDecimal: minutesToHoursString(workedMinutes),
  };
}

export interface PayrollExportRowInput {
  employeeId: string;
  employeeCode?: string | null;
  fullName: string;
  rfc?: string | null;
  curp?: string | null;
  nss?: string | null;
  department?: string | null;
  regularMinutes: number;
  overtimeMinutes: number;
  hourlyRateCents: Cents;
  overtimeMultiplier?: number;
  tipsCents?: Cents;
  grossEstimateCents?: Cents;
}

export interface PayrollExportCsvOptions {
  overtimeMultiplier?: number;
  includeBom?: boolean;
  lineEnding?: "\n" | "\r\n";
}

const FORMULA_PREFIX_REGEX = /^\s*[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell per RFC 4180 while neutralizing spreadsheet formula
 * injection (`=`, `+`, `-`, `@`, `\t`, `\r`) and preserving leading zeros.
 */
export function escapeCsvCell(rawValue: string | number | null | undefined): string {
  if (rawValue === undefined || rawValue === null) {
    return "";
  }
  const str = String(rawValue);
  const neutralized = FORMULA_PREFIX_REGEX.test(str) ? `'${str}` : str;
  if (
    neutralized.includes(",") ||
    neutralized.includes('"') ||
    neutralized.includes("\n") ||
    neutralized.includes("\r")
  ) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }
  return neutralized;
}

function assertNonNegativeMinutes(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new AttendanceError(`${label} debe ser un entero no negativo, recibido ${value}`);
  }
  return normalizeZero(value);
}

function centsToPesosFixed(cents: Cents): string {
  return new Decimal(cents).div(100).toFixed(2);
}

function sanitizeTaxIdentifier(value: string | null | undefined): string {
  if (!value) return "";
  return value.replaceAll(/[\r\n]+/g, " ").trim().toUpperCase();
}

export function computePayrollGrossEstimateCents(params: {
  regularMinutes: number;
  overtimeMinutes: number;
  hourlyRateCents: Cents;
  overtimeMultiplier?: number;
}): Cents {
  const regularMinutes = assertNonNegativeMinutes(params.regularMinutes, "regularMinutes");
  const overtimeMinutes = assertNonNegativeMinutes(params.overtimeMinutes, "overtimeMinutes");
  const hourlyRateCents = assertNonNegativeCents(params.hourlyRateCents, "hourlyRateCents");
  const multiplier = params.overtimeMultiplier ?? DEFAULT_OVERTIME_MULTIPLIER;

  if (!Number.isFinite(multiplier) || multiplier < 1) {
    throw new AttendanceError(`overtimeMultiplier debe ser >= 1, recibido ${multiplier}`);
  }

  const regularPay = new Decimal(hourlyRateCents).mul(regularMinutes).div(60);
  const overtimePay = new Decimal(hourlyRateCents).mul(overtimeMinutes).div(60).mul(multiplier);
  const gross = regularPay
    .plus(overtimePay)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  return assertNonNegativeCents(gross, "grossEstimateCents");
}

const PAYROLL_CSV_HEADERS = [
  "codigo_empleado",
  "nombre_completo",
  "rfc",
  "curp",
  "nss",
  "departamento",
  "horas_regulares",
  "horas_extra",
  "horas_totales",
  "salario_hora_mxn",
  "ingreso_bruto_estimado_mxn",
  "propinas_mxn",
  "total_percepciones_mxn",
] as const;

/**
 * Generates an RFC-4180 and formula-injection-safe CSV string for CONTPAQi / Aspel NOI
 * payroll import with formatted regular/overtime hours, gross pay estimate, and tips.
 */
export function buildPayrollExportCsv(
  rows: readonly PayrollExportRowInput[],
  options?: PayrollExportCsvOptions
): string {
  const lineEnding = options?.lineEnding ?? "\n";
  const defaultMultiplier = options?.overtimeMultiplier ?? DEFAULT_OVERTIME_MULTIPLIER;
  const csvLines: string[] = [PAYROLL_CSV_HEADERS.join(",")];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (!row.employeeId.trim() || !row.fullName.trim()) {
      throw new AttendanceError(`Fila ${i + 1}: employeeId y fullName son obligatorios`);
    }

    const regularMinutes = assertNonNegativeMinutes(
      row.regularMinutes,
      `rows[${i}].regularMinutes`
    );
    const overtimeMinutes = assertNonNegativeMinutes(
      row.overtimeMinutes,
      `rows[${i}].overtimeMinutes`
    );
    const hourlyRateCents = assertNonNegativeCents(
      row.hourlyRateCents,
      `rows[${i}].hourlyRateCents`
    );
    const tipsCents = assertNonNegativeCents(row.tipsCents ?? 0, `rows[${i}].tipsCents`);
    const grossEstimateCents =
      row.grossEstimateCents !== undefined
        ? assertNonNegativeCents(row.grossEstimateCents, `rows[${i}].grossEstimateCents`)
        : computePayrollGrossEstimateCents({
            regularMinutes,
            overtimeMinutes,
            hourlyRateCents,
            overtimeMultiplier: row.overtimeMultiplier ?? defaultMultiplier,
          });

    const totalPercepcionesCents = grossEstimateCents + tipsCents;
    const totalMinutes = regularMinutes + overtimeMinutes;

    const cells = [
      escapeCsvCell(row.employeeCode?.trim() || row.employeeId.trim()),
      escapeCsvCell(row.fullName.trim()),
      escapeCsvCell(sanitizeTaxIdentifier(row.rfc)),
      escapeCsvCell(sanitizeTaxIdentifier(row.curp)),
      escapeCsvCell(sanitizeTaxIdentifier(row.nss)),
      escapeCsvCell(row.department?.trim() ?? ""),
      minutesToHoursString(regularMinutes),
      minutesToHoursString(overtimeMinutes),
      minutesToHoursString(totalMinutes),
      centsToPesosFixed(hourlyRateCents),
      centsToPesosFixed(grossEstimateCents),
      centsToPesosFixed(tipsCents),
      centsToPesosFixed(totalPercepcionesCents),
    ];

    csvLines.push(cells.join(","));
  }

  const body = csvLines.join(lineEnding);
  return options?.includeBom ? `\uFEFF${body}` : body;
}
