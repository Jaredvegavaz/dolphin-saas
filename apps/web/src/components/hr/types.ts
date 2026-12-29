import type {
  AttendanceCheckInMode,
  AttendanceCheckOutMode,
  AttendanceRecordState,
  EmployeePosRole,
  PayrollExportStatus,
  ShiftAssignmentStatus,
} from "@dolphin/db";
import type { LocationSummary } from "@/lib/session";

export interface KioskOpenAttendanceDto {
  id: string;
  checkInAtIso: string;
  notes: string | null;
  shiftLabel: string | null;
  defaultBreakMinutes: number;
}

export interface KioskTodayShiftDto {
  id: string;
  scheduleName: string | null;
  startsAtIso: string;
  endsAtIso: string;
  unpaidBreakMinutes: number;
  status: ShiftAssignmentStatus;
}

export interface KioskEmployeeDto {
  id: string;
  fullName: string;
  badgeCode: string | null;
  posRole: EmployeePosRole;
  locationId: string;
  hasPin: boolean;
  openAttendance: KioskOpenAttendanceDto | null;
  /** An entry of another day that never got its exit; the manager writes it in Asistencia. */
  missedExitAtIso: string | null;
  todayShift: KioskTodayShiftDto | null;
}

export interface KioskBootstrapData {
  location: LocationSummary;
  locations: LocationSummary[];
  serverNowIso: string;
  employees: KioskEmployeeDto[];
}

export interface AttendanceRowDto {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeBadge: string | null;
  employeePosRole: EmployeePosRole;
  locationId: string;
  locationName: string;
  workDateIso: string;
  checkInAtIso: string;
  checkOutAtIso: string | null;
  breakMinutes: number;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  scheduledMinutes: number;
  inMode: AttendanceCheckInMode;
  outMode: AttendanceCheckOutMode | null;
  state: AttendanceRecordState;
  validatedByName: string | null;
  validatedAtIso: string | null;
  notes: string | null;
  shiftScheduleName: string | null;
}

export interface ShiftScheduleDto {
  id: string;
  locationId: string;
  locationName: string;
  name: string;
  startTimeHHMM: string;
  endTimeHHMM: string;
  unpaidBreakMinutes: number;
  daysOfWeek: number[];
  isActive: boolean;
  assignmentsCount: number;
}

export interface ShiftAssignmentDto {
  id: string;
  locationId: string;
  locationName: string;
  employeeId: string;
  employeeName: string;
  employeePosRole: EmployeePosRole;
  scheduleId: string | null;
  scheduleName: string | null;
  shiftDateIso: string;
  startsAtIso: string;
  endsAtIso: string;
  unpaidBreakMinutes: number;
  status: ShiftAssignmentStatus;
}

export interface PayrollPreviewRowDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  posRole: EmployeePosRole;
  department: string;
  locationId: string;
  locationName: string;
  hourlyRateCents: number;
  attendanceCount: number;
  regularMinutes: number;
  overtimeMinutes: number;
  grossEstimateCents: number;
  tipsCents: number;
  totalPerceptionsCents: number;
}

export interface PayrollPreviewSummaryDto {
  periodStart: string;
  periodEnd: string;
  onlyValidated: boolean;
  overtimeMultiplier: number;
  rows: PayrollPreviewRowDto[];
  totalRegularMinutes: number;
  totalOvertimeMinutes: number;
  totalGrossEstimateCents: number;
  totalReportedTipsCents: number;
}

export interface PayrollBatchHistoryDto {
  id: string;
  locationId: string | null;
  locationName: string;
  periodStartIso: string;
  periodEndIso: string;
  status: PayrollExportStatus;
  totalRegularMinutes: number;
  totalOvertimeMinutes: number;
  totalGrossEstimateCents: number;
  totalReportedTipsCents: number;
  exportedByName: string | null;
  createdAtIso: string;
}

export interface HrAdminEmployeeDto {
  id: string;
  fullName: string;
  badgeCode: string | null;
  posRole: EmployeePosRole;
  locationId: string;
  locationName: string;
  hourlyRateCents: number;
  isActive: boolean;
}

export interface HrWorkspaceBootstrap {
  canManageTeam: boolean;
  serverNowIso: string;
  activeLocation: LocationSummary;
  locations: LocationSummary[];
  defaultDateFrom: string;
  defaultDateTo: string;
  employees: HrAdminEmployeeDto[];
  attendanceRecords: AttendanceRowDto[];
  schedules: ShiftScheduleDto[];
  assignments: ShiftAssignmentDto[];
  payrollPreview: PayrollPreviewSummaryDto;
  payrollBatches: PayrollBatchHistoryDto[];
}

export const PAYROLL_STATUS_LABELS: Record<PayrollExportStatus, string> = {
  DRAFT: "Borrador",
  LOCKED: "Cerrada",
  EXPORTED: "Descargada",
};
