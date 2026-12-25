import {
  assertMemberPermission,
  createId,
  getTenantDb,
  PermissionDeniedError,
  Prisma,
  type EmployeePosRole,
  type TenantTxClient,
} from "@dolphin/db";
import { DEFAULT_DAILY_SCHEDULED_MINUTES } from "@dolphin/domain";
import type {
  AttendanceRowDto,
  ShiftAssignmentDto,
  ShiftScheduleDto,
} from "@/components/hr/types";
import { PIN_LIMIT, takeAttempt } from "@/lib/attempt-limit";
import { verifyEmployeePin } from "@/lib/operator-pin";
import type { LocationSummary, TenantSessionContext } from "@/lib/session";
import { computeNetScheduledMinutes } from "@/schemas/hr";

export type HrActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const ATTENDANCE_INCLUDE = {
  employee: { select: { fullName: true, badgeCode: true, posRole: true } },
  location: { select: { name: true } },
  validatedByUser: { select: { name: true } },
  shiftAssignment: {
    select: {
      id: true,
      status: true,
      startsAt: true,
      endsAt: true,
      unpaidBreakMinutes: true,
      schedule: {
        select: {
          name: true,
          startTimeHHMM: true,
          endTimeHHMM: true,
          unpaidBreakMinutes: true,
        },
      },
    },
  },
} as const;

export function assertCanManageHr(ctx: TenantSessionContext): string | null {
  try {
    assertMemberPermission(ctx.memberRole, "canManageTeam");
    return null;
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return "No tienes permisos para administrar asistencia, horarios o nómina";
    }
    throw error;
  }
}

export function resolveLocationTimezone(
  ctx: TenantSessionContext,
  locationId?: string | null,
): string {
  if (!locationId) {
    return ctx.location.timezone;
  }
  const matched = ctx.locations.find((loc) => loc.id === locationId);
  return matched?.timezone ?? ctx.location.timezone;
}

export async function verifyKioskEmployeePin(
  ctx: TenantSessionContext,
  params: { locationId: string; employeeId: string; pin: string },
): Promise<
  | {
      ok: true;
      targetLocation: LocationSummary;
      employee: { id: string; fullName: string; locationId: string };
    }
  | { ok: false; error: string }
> {
  const targetLocation = ctx.locations.find((loc) => loc.id === params.locationId);
  if (!targetLocation) {
    return { ok: false, error: "Sucursal no encontrada en tu organización" };
  }

  const db = getTenantDb(ctx.tenantCtx);
  const employee = await db.employee.findFirst({
    where: { id: params.employeeId, isActive: true },
    select: { id: true, fullName: true, locationId: true, pinHash: true },
  });

  if (!employee) {
    return { ok: false, error: "Colaborador no encontrado o inactivo" };
  }
  if (!employee.pinHash) {
    return { ok: false, error: "Este colaborador aún no tiene PIN asignado en Equipo" };
  }

  const attempt = takeAttempt(PIN_LIMIT, `clock:${employee.id}`);
  if (!attempt.ok) return attempt;
  const pinValid = await verifyEmployeePin(employee.pinHash, params.pin);
  if (!pinValid) {
    return { ok: false, error: "PIN incorrecto. Verifica e intenta de nuevo." };
  }
  attempt.refund();

  return {
    ok: true,
    targetLocation,
    employee: { id: employee.id, fullName: employee.fullName, locationId: employee.locationId },
  };
}

export function computeScheduledMinutesForRecord(
  shiftAssignment: {
    startsAt: Date;
    endsAt: Date;
    unpaidBreakMinutes: number;
    schedule: {
      startTimeHHMM: string;
      endTimeHHMM: string;
      unpaidBreakMinutes: number;
    } | null;
  } | null,
): number | null {
  if (!shiftAssignment) return null;
  if (shiftAssignment.schedule) {
    return computeNetScheduledMinutes(
      shiftAssignment.schedule.startTimeHHMM,
      shiftAssignment.schedule.endTimeHHMM,
      shiftAssignment.schedule.unpaidBreakMinutes,
    );
  }
  const grossMinutes = Math.floor(
    (shiftAssignment.endsAt.getTime() - shiftAssignment.startsAt.getTime()) / 60_000,
  );
  return Math.max(0, grossMinutes - shiftAssignment.unpaidBreakMinutes);
}

export function serializeAttendanceRow(row: {
  id: string;
  employeeId: string;
  locationId: string;
  workDate: Date;
  checkInAt: Date;
  checkOutAt: Date | null;
  breakMinutes: number;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  inMode: AttendanceRowDto["inMode"];
  outMode: AttendanceRowDto["outMode"];
  state: AttendanceRowDto["state"];
  validatedAt: Date | null;
  notes: string | null;
  employee: { fullName: string; badgeCode: string | null; posRole: EmployeePosRole };
  location: { name: string };
  validatedByUser: { name: string } | null;
  shiftAssignment: {
    startsAt: Date;
    endsAt: Date;
    unpaidBreakMinutes: number;
    schedule: {
      name: string;
      startTimeHHMM: string;
      endTimeHHMM: string;
      unpaidBreakMinutes: number;
    } | null;
  } | null;
}): AttendanceRowDto {
  const scheduled = computeScheduledMinutesForRecord(row.shiftAssignment);
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: row.employee.fullName,
    employeeBadge: row.employee.badgeCode,
    employeePosRole: row.employee.posRole,
    locationId: row.locationId,
    locationName: row.location.name,
    workDateIso: row.workDate.toISOString(),
    checkInAtIso: row.checkInAt.toISOString(),
    checkOutAtIso: row.checkOutAt ? row.checkOutAt.toISOString() : null,
    breakMinutes: row.breakMinutes,
    workedMinutes: row.workedMinutes,
    regularMinutes: row.regularMinutes,
    overtimeMinutes: row.overtimeMinutes,
    scheduledMinutes: scheduled ?? DEFAULT_DAILY_SCHEDULED_MINUTES,
    inMode: row.inMode,
    outMode: row.outMode,
    state: row.state,
    validatedByName: row.validatedByUser?.name ?? null,
    validatedAtIso: row.validatedAt ? row.validatedAt.toISOString() : null,
    notes: row.notes,
    shiftScheduleName: row.shiftAssignment?.schedule?.name ?? null,
  };
}

export function serializeShiftSchedule(row: {
  id: string;
  locationId: string;
  name: string;
  startTimeHHMM: string;
  endTimeHHMM: string;
  unpaidBreakMinutes: number;
  daysOfWeek: number[];
  isActive: boolean;
  location: { name: string };
  _count: { assignments: number };
}): ShiftScheduleDto {
  return {
    id: row.id,
    locationId: row.locationId,
    locationName: row.location.name,
    name: row.name,
    startTimeHHMM: row.startTimeHHMM,
    endTimeHHMM: row.endTimeHHMM,
    unpaidBreakMinutes: row.unpaidBreakMinutes,
    daysOfWeek: row.daysOfWeek,
    isActive: row.isActive,
    assignmentsCount: row._count.assignments,
  };
}

export function serializeShiftAssignment(row: {
  id: string;
  locationId: string;
  employeeId: string;
  scheduleId: string | null;
  shiftDate: Date;
  startsAt: Date;
  endsAt: Date;
  unpaidBreakMinutes: number;
  status: ShiftAssignmentDto["status"];
  location: { name: string };
  employee: { fullName: string; posRole: EmployeePosRole };
  schedule: { name: string } | null;
}): ShiftAssignmentDto {
  return {
    id: row.id,
    locationId: row.locationId,
    locationName: row.location.name,
    employeeId: row.employeeId,
    employeeName: row.employee.fullName,
    employeePosRole: row.employee.posRole,
    scheduleId: row.scheduleId,
    scheduleName: row.schedule?.name ?? null,
    shiftDateIso: row.shiftDate.toISOString(),
    startsAtIso: row.startsAt.toISOString(),
    endsAtIso: row.endsAt.toISOString(),
    unpaidBreakMinutes: row.unpaidBreakMinutes,
    status: row.status,
  };
}

export async function writeHrAuditLog(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    action: string;
    entityType: string;
    entityId: string;
    locationId?: string | null;
    actorEmployeeId?: string | null;
    metadata?: Prisma.InputJsonObject;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: params.locationId ?? ctx.location.id,
      actorUserId: ctx.actorUserId,
      actorEmployeeId:
        params.actorEmployeeId ?? ctx.operator?.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? {},
    },
  });
}
