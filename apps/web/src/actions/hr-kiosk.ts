"use server";

import { revalidatePath } from "next/cache";
import {
  AttendanceCheckInMode,
  AttendanceCheckOutMode,
  AttendanceRecordState,
  createId,
  ShiftAssignmentStatus,
  withTenantTransaction,
} from "@dolphin/db";
import {
  AttendanceError,
  computeAttendanceSplit,
  formatDateInTimezone,
  getTodayDateString,
} from "@dolphin/domain";
import type { KioskBootstrapData } from "@/components/hr/types";
import { getOldestOpenEntry } from "@/lib/current-shift";
import { handOverDishes } from "@/lib/kitchen-assignment";
import { requireTenantContext } from "@/lib/session";
import {
  clockInEmployeeSchema,
  clockOutEmployeeSchema,
  type ClockInEmployeeInput,
  type ClockOutEmployeeInput,
} from "@/schemas/hr";
import { loadKioskBootstrap } from "./hr-queries";
import {
  computeScheduledMinutesForRecord,
  verifyKioskEmployeePin,
  writeHrAuditLog,
  type HrActionResult,
} from "./hr-shared";

class KioskActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KioskActionError";
  }
}

export async function refreshKioskStateAction(
  locationId?: string,
): Promise<HrActionResult<KioskBootstrapData>> {
  const ctx = await requireTenantContext();
  const data = await loadKioskBootstrap(ctx, locationId);
  return { ok: true, data };
}

export async function clockInEmployeeAction(
  rawInput: ClockInEmployeeInput,
): Promise<
  HrActionResult<{
    attendanceId: string;
    employeeName: string;
    checkInAtIso: string;
    bootstrap: KioskBootstrapData;
  }>
> {
  const parsed = clockInEmployeeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del registro",
    };
  }

  const ctx = await requireTenantContext();
  const verified = await verifyKioskEmployeePin(ctx, parsed.data);
  if (!verified.ok) return verified;
  const { targetLocation, employee } = verified;

  const cleanNotes =
    parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null;

  try {
    const created = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await tx.$executeRaw`SELECT id FROM "Employee" WHERE id = ${employee.id} FOR UPDATE`;

      const now = new Date();
      // A forgotten exit does not stop anybody from starting today; the manager writes it later.
      const existingOpen = await tx.attendanceRecord.findFirst({
        where: {
          employeeId: employee.id,
          checkOutAt: null,
          checkInAt: { gte: getOldestOpenEntry(now) },
        },
        select: {
          id: true,
          checkInAt: true,
          location: { select: { name: true, timezone: true } },
        },
      });

      if (existingOpen) {
        const formattedTime = formatDateInTimezone(
          existingOpen.checkInAt,
          existingOpen.location.timezone,
          { hour: "numeric", minute: "2-digit" },
        );
        throw new KioskActionError(
          `${employee.fullName} ya tiene una entrada abierta en ${existingOpen.location.name} desde las ${formattedTime}`,
        );
      }

      const todayStr = getTodayDateString(targetLocation.timezone, now);
      const workDate = new Date(`${todayStr}T00:00:00.000Z`);

      const matchingAssignment = await tx.shiftAssignment.findFirst({
        where: {
          employeeId: employee.id,
          locationId: targetLocation.id,
          shiftDate: workDate,
          status: {
            in: [ShiftAssignmentStatus.SCHEDULED, ShiftAssignmentStatus.CONFIRMED],
          },
        },
        orderBy: { startsAt: "asc" },
        select: { id: true, status: true },
      });

      if (
        matchingAssignment &&
        matchingAssignment.status === ShiftAssignmentStatus.SCHEDULED
      ) {
        await tx.shiftAssignment.update({
          where: { id: matchingAssignment.id },
          data: { status: ShiftAssignmentStatus.CONFIRMED },
        });
      }

      const record = await tx.attendanceRecord.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: targetLocation.id,
          employeeId: employee.id,
          shiftAssignmentId: matchingAssignment?.id ?? null,
          workDate,
          checkInAt: now,
          checkOutAt: null,
          breakMinutes: 0,
          workedMinutes: 0,
          regularMinutes: 0,
          overtimeMinutes: 0,
          inMode: AttendanceCheckInMode.KIOSK_PIN,
          outMode: null,
          state: AttendanceRecordState.OPEN,
          notes: cleanNotes,
        },
        select: { id: true, checkInAt: true },
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.clock_in",
        entityType: "AttendanceRecord",
        entityId: record.id,
        locationId: targetLocation.id,
        actorEmployeeId: employee.id,
        metadata: {
          employeeId: employee.id,
          inMode: AttendanceCheckInMode.KIOSK_PIN,
          shiftAssignmentId: matchingAssignment?.id ?? null,
        },
      });

      return record;
    });

    revalidatePath("/reloj");
    revalidatePath("/app/asistencia");
    const bootstrap = await loadKioskBootstrap(ctx, targetLocation.id);

    return {
      ok: true,
      data: {
        attendanceId: created.id,
        employeeName: employee.fullName,
        checkInAtIso: created.checkInAt.toISOString(),
        bootstrap,
      },
    };
  } catch (error) {
    if (error instanceof KioskActionError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos registrar la entrada. Intenta de nuevo." };
  }
}

export async function clockOutEmployeeAction(
  rawInput: ClockOutEmployeeInput,
): Promise<
  HrActionResult<{
    attendanceId: string;
    employeeName: string;
    checkOutAtIso: string;
    workedMinutes: number;
    regularMinutes: number;
    overtimeMinutes: number;
    bootstrap: KioskBootstrapData;
  }>
> {
  const parsed = clockOutEmployeeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de salida",
    };
  }

  const ctx = await requireTenantContext();
  const verified = await verifyKioskEmployeePin(ctx, parsed.data);
  if (!verified.ok) return verified;
  const { targetLocation, employee } = verified;

  const cleanNotes =
    parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null;

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await tx.$executeRaw`SELECT id FROM "Employee" WHERE id = ${employee.id} FOR UPDATE`;

      const now = new Date();
      // Closing a forgotten entry the next day would pay the whole night as overtime.
      const openRecord = await tx.attendanceRecord.findFirst({
        where: {
          employeeId: employee.id,
          checkOutAt: null,
          checkInAt: { gte: getOldestOpenEntry(now) },
        },
        orderBy: { checkInAt: "desc" },
        include: {
          shiftAssignment: {
            select: {
              id: true,
              status: true,
              startsAt: true,
              endsAt: true,
              unpaidBreakMinutes: true,
              schedule: {
                select: {
                  startTimeHHMM: true,
                  endTimeHHMM: true,
                  unpaidBreakMinutes: true,
                },
              },
            },
          },
        },
      });

      if (!openRecord) {
        throw new KioskActionError(
          `${employee.fullName} no tiene una entrada abierta en este momento`,
        );
      }

      const scheduledMinutes = computeScheduledMinutesForRecord(
        openRecord.shiftAssignment,
      );
      const split = computeAttendanceSplit({
        checkInAt: openRecord.checkInAt,
        checkOutAt: now,
        breakMinutes: parsed.data.breakMinutes,
        scheduledMinutes,
      });

      const mergedNotes = cleanNotes
        ? openRecord.notes
          ? `${openRecord.notes} · ${cleanNotes}`
          : cleanNotes
        : openRecord.notes;

      const record = await tx.attendanceRecord.update({
        where: { id: openRecord.id },
        data: {
          checkOutAt: now,
          breakMinutes: split.breakMinutes,
          workedMinutes: split.workedMinutes,
          regularMinutes: split.regularMinutes,
          overtimeMinutes: split.overtimeMinutes,
          outMode: AttendanceCheckOutMode.KIOSK_PIN,
          state: AttendanceRecordState.DRAFT,
          notes: mergedNotes,
        },
        select: {
          id: true,
          locationId: true,
          checkOutAt: true,
          workedMinutes: true,
          regularMinutes: true,
          overtimeMinutes: true,
        },
      });

      // Off the clock, the phone goes quiet until its owner opens Dolphin again.
      await tx.readyAlertDevice.deleteMany({ where: { employeeId: employee.id } });

      if (
        openRecord.shiftAssignment &&
        openRecord.shiftAssignment.status !== ShiftAssignmentStatus.CANCELLED
      ) {
        await tx.shiftAssignment.update({
          where: { id: openRecord.shiftAssignment.id },
          data: { status: ShiftAssignmentStatus.COMPLETED },
        });
      }

      await writeHrAuditLog(tx, ctx, {
        action: "hr.clock_out",
        entityType: "AttendanceRecord",
        entityId: record.id,
        locationId: record.locationId,
        actorEmployeeId: employee.id,
        metadata: {
          employeeId: employee.id,
          outMode: AttendanceCheckOutMode.KIOSK_PIN,
          breakMinutes: split.breakMinutes,
          workedMinutes: split.workedMinutes,
          regularMinutes: split.regularMinutes,
          overtimeMinutes: split.overtimeMinutes,
        },
      });

      return record;
    });

    await handOverDishes(
      ctx.tenantCtx,
      { organizationId: ctx.organization.id, locationId: updated.locationId },
      employee.id,
    );
    revalidatePath("/reloj");
    revalidatePath("/app/asistencia");
    const bootstrap = await loadKioskBootstrap(ctx, targetLocation.id);

    return {
      ok: true,
      data: {
        attendanceId: updated.id,
        employeeName: employee.fullName,
        checkOutAtIso: (updated.checkOutAt ?? new Date()).toISOString(),
        workedMinutes: updated.workedMinutes,
        regularMinutes: updated.regularMinutes,
        overtimeMinutes: updated.overtimeMinutes,
        bootstrap,
      },
    };
  } catch (error) {
    if (error instanceof KioskActionError || error instanceof AttendanceError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos registrar la salida. Intenta de nuevo." };
  }
}
