import { getTenantDb, hasMemberPermission } from "@dolphin/db";
import { DEFAULT_OVERTIME_MULTIPLIER, getTodayDateString } from "@dolphin/domain";
import type {
  HrWorkspaceBootstrap,
  KioskBootstrapData,
  KioskEmployeeDto,
} from "@/components/hr/types";
import { getOldestOpenEntry } from "@/lib/current-shift";
import type { TenantSessionContext } from "@/lib/session";
import {
  buildPayrollPreviewData,
  serializePayrollBatch,
} from "./hr-payroll-shared";
import {
  serializeAttendanceRow,
  serializeShiftAssignment,
  serializeShiftSchedule,
} from "./hr-shared";

function shiftIsoDateDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map((v) => Number.parseInt(v, 10));
  const dt = new Date(
    Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays),
  );
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function loadKioskBootstrap(
  ctx: TenantSessionContext,
  requestedLocationId?: string,
): Promise<KioskBootstrapData> {
  const targetLocation =
    (requestedLocationId
      ? ctx.locations.find((loc) => loc.id === requestedLocationId)
      : undefined) ?? ctx.location;

  const db = getTenantDb(ctx.tenantCtx);
  const now = new Date();
  const todayStr = getTodayDateString(targetLocation.timezone, now);
  const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

  const [employees, openAttendances, todayAssignments] = await Promise.all([
    db.employee.findMany({
      where: {
        isActive: true,
        locationId: targetLocation.id,
      },
      orderBy: [{ fullName: "asc" }],
      select: {
        id: true,
        fullName: true,
        badgeCode: true,
        posRole: true,
        locationId: true,
        pinHash: true,
      },
    }),
    db.attendanceRecord.findMany({
      where: {
        checkOutAt: null,
        employee: {
          isActive: true,
          locationId: targetLocation.id,
        },
      },
      orderBy: { checkInAt: "desc" },
      include: {
        shiftAssignment: {
          include: {
            schedule: {
              select: { name: true, unpaidBreakMinutes: true },
            },
          },
        },
      },
    }),
    db.shiftAssignment.findMany({
      where: {
        locationId: targetLocation.id,
        shiftDate: todayDate,
        status: { in: ["SCHEDULED", "CONFIRMED"] },
      },
      orderBy: { startsAt: "asc" },
      include: {
        schedule: { select: { name: true } },
      },
    }),
  ]);

  const oldestOpenEntry = getOldestOpenEntry(now);
  const openMap = new Map<string, (typeof openAttendances)[number]>();
  for (const open of openAttendances) {
    if (!openMap.has(open.employeeId)) {
      openMap.set(open.employeeId, open);
    }
  }

  const todayShiftMap = new Map<string, (typeof todayAssignments)[number]>();
  for (const assignment of todayAssignments) {
    if (!todayShiftMap.has(assignment.employeeId)) {
      todayShiftMap.set(assignment.employeeId, assignment);
    }
  }

  const kioskEmployees: KioskEmployeeDto[] = employees.map((emp) => {
    const latest = openMap.get(emp.id);
    const open = latest && latest.checkInAt >= oldestOpenEntry ? latest : undefined;
    const todayShift = todayShiftMap.get(emp.id);

    return {
      id: emp.id,
      fullName: emp.fullName,
      badgeCode: emp.badgeCode,
      posRole: emp.posRole,
      locationId: emp.locationId,
      hasPin: Boolean(emp.pinHash),
      openAttendance: open
        ? {
            id: open.id,
            checkInAtIso: open.checkInAt.toISOString(),
            notes: open.notes,
            shiftLabel: open.shiftAssignment?.schedule?.name ?? null,
            defaultBreakMinutes:
              open.shiftAssignment?.unpaidBreakMinutes ??
              open.shiftAssignment?.schedule?.unpaidBreakMinutes ??
              0,
          }
        : null,
      missedExitAtIso: latest && !open ? latest.checkInAt.toISOString() : null,
      todayShift: todayShift
        ? {
            id: todayShift.id,
            scheduleName: todayShift.schedule?.name ?? null,
            startsAtIso: todayShift.startsAt.toISOString(),
            endsAtIso: todayShift.endsAt.toISOString(),
            unpaidBreakMinutes: todayShift.unpaidBreakMinutes,
            status: todayShift.status,
          }
        : null,
    };
  });

  return {
    location: targetLocation,
    locations: ctx.locations,
    serverNowIso: now.toISOString(),
    employees: kioskEmployees,
  };
}

export async function loadHrWorkspaceBootstrap(
  ctx: TenantSessionContext,
): Promise<HrWorkspaceBootstrap> {
  const db = getTenantDb(ctx.tenantCtx);
  const canManageTeam = hasMemberPermission(ctx.memberRole, "canManageTeam");
  const now = new Date();
  const todayStr = getTodayDateString(ctx.location.timezone, now);
  const defaultDateFrom = shiftIsoDateDays(todayStr, -13);
  const defaultDateTo = todayStr;

  const workDateStart = new Date(`${defaultDateFrom}T00:00:00.000Z`);
  const workDateEnd = new Date(`${defaultDateTo}T23:59:59.999Z`);
  const upcomingEnd = new Date(
    `${shiftIsoDateDays(todayStr, 14)}T23:59:59.999Z`,
  );

  const [employees, attendanceRows, schedules, assignments, payrollBatches] =
    await Promise.all([
      db.employee.findMany({
        orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
        include: { location: { select: { name: true } } },
      }),
      db.attendanceRecord.findMany({
        where: {
          OR: [
            { checkOutAt: null },
            { workDate: { gte: workDateStart, lte: workDateEnd } },
          ],
        },
        include: {
          employee: {
            select: { fullName: true, badgeCode: true, posRole: true },
          },
          location: { select: { name: true } },
          validatedByUser: { select: { name: true } },
          shiftAssignment: {
            select: {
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
        },
        orderBy: [{ workDate: "desc" }, { checkInAt: "desc" }],
        take: 300,
      }),
      db.shiftSchedule.findMany({
        include: {
          location: { select: { name: true } },
          _count: { select: { assignments: true } },
        },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
      db.shiftAssignment.findMany({
        where: {
          shiftDate: { gte: workDateStart, lte: upcomingEnd },
        },
        include: {
          location: { select: { name: true } },
          employee: { select: { fullName: true, posRole: true } },
          schedule: { select: { name: true } },
        },
        orderBy: [{ shiftDate: "desc" }, { startsAt: "asc" }],
        take: 250,
      }),
      db.payrollExportBatch.findMany({
        include: {
          location: { select: { name: true } },
          exportedByUser: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

  const payrollPreview = canManageTeam
    ? await buildPayrollPreviewData(db, {
        periodStart: defaultDateFrom,
        periodEnd: defaultDateTo,
        locationId: "ALL",
        onlyValidated: true,
        overtimeMultiplier: DEFAULT_OVERTIME_MULTIPLIER,
        timeZone: ctx.location.timezone,
      })
    : {
        periodStart: defaultDateFrom,
        periodEnd: defaultDateTo,
        onlyValidated: true,
        overtimeMultiplier: DEFAULT_OVERTIME_MULTIPLIER,
        rows: [],
        totalRegularMinutes: 0,
        totalOvertimeMinutes: 0,
        totalGrossEstimateCents: 0,
        totalReportedTipsCents: 0,
      };

  return {
    canManageTeam,
    serverNowIso: now.toISOString(),
    activeLocation: ctx.location,
    locations: ctx.locations,
    defaultDateFrom,
    defaultDateTo,
    employees: employees.map((emp) => ({
      id: emp.id,
      fullName: emp.fullName,
      badgeCode: emp.badgeCode,
      posRole: emp.posRole,
      locationId: emp.locationId,
      locationName: emp.location.name,
      hourlyRateCents: emp.hourlyRateCents,
      isActive: emp.isActive,
    })),
    attendanceRecords: attendanceRows.map(serializeAttendanceRow),
    schedules: schedules.map(serializeShiftSchedule),
    assignments: assignments.map(serializeShiftAssignment),
    payrollPreview,
    payrollBatches: payrollBatches.map(serializePayrollBatch),
  };
}
