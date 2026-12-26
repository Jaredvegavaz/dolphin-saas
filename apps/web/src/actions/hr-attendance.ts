"use server";

import { revalidatePath } from "next/cache";
import {
  AttendanceCheckOutMode,
  AttendanceRecordState,
  getTenantDb,
  ShiftAssignmentStatus,
  withTenantTransaction,
} from "@dolphin/db";
import { AttendanceError, computeAttendanceSplit } from "@dolphin/domain";
import type { AttendanceRowDto } from "@/components/hr/types";
import { handOverDishes } from "@/lib/kitchen-assignment";
import { requireTenantContext } from "@/lib/session";
import {
  attendanceFilterSchema,
  forceCheckoutAttendanceSchema,
  updateAttendanceDraftSchema,
  type AttendanceFilterInput,
  type ForceCheckoutAttendanceInput,
  type UpdateAttendanceDraftInput,
} from "@/schemas/hr";
import {
  ATTENDANCE_INCLUDE,
  assertCanManageHr,
  computeScheduledMinutesForRecord,
  serializeAttendanceRow,
  writeHrAuditLog,
  type HrActionResult,
} from "./hr-shared";

class AttendanceActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttendanceActionError";
  }
}

export async function listAttendanceRecordsAction(
  rawFilter: AttendanceFilterInput,
): Promise<HrActionResult<AttendanceRowDto[]>> {
  const parsed = attendanceFilterSchema.safeParse(rawFilter);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Filtros de fecha inválidos",
    };
  }

  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);
  const { dateFrom, dateTo, locationId, state } = parsed.data;

  const workDateStart = new Date(`${dateFrom}T00:00:00.000Z`);
  const workDateEnd = new Date(`${dateTo}T23:59:59.999Z`);
  const locationFilter =
    locationId && locationId !== "ALL" ? locationId : undefined;

  const rows = await db.attendanceRecord.findMany({
    where: {
      ...(locationFilter ? { locationId: locationFilter } : {}),
      ...(state !== "ALL" ? { state } : {}),
      ...(state === "OPEN"
        ? {}
        : {
            OR: [
              ...(state === "ALL" ? [{ checkOutAt: null }] : []),
              { workDate: { gte: workDateStart, lte: workDateEnd } },
            ],
          }),
    },
    include: ATTENDANCE_INCLUDE,
    orderBy: [{ workDate: "desc" }, { checkInAt: "desc" }],
    take: 400,
  });

  return { ok: true, data: rows.map(serializeAttendanceRow) };
}

export async function updateAttendanceDraftAction(
  rawInput: UpdateAttendanceDraftInput,
): Promise<HrActionResult<AttendanceRowDto>> {
  const parsed = updateAttendanceDraftSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los minutos o notas",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  const cleanNotes =
    parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null;

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.attendanceRecord.findFirst({
        where: { id: parsed.data.attendanceId },
        include: ATTENDANCE_INCLUDE,
      });
      if (!existing) {
        throw new AttendanceActionError("Registro de asistencia no encontrado");
      }

      if (existing.state === AttendanceRecordState.VALIDATED) {
        throw new AttendanceActionError(
          "Una asistencia validada no puede editarse directamente; recházala primero si requieres corregirla",
        );
      }

      if (!existing.checkOutAt) {
        const record = await tx.attendanceRecord.update({
          where: { id: existing.id },
          data: { notes: cleanNotes },
          include: ATTENDANCE_INCLUDE,
        });
        await writeHrAuditLog(tx, ctx, {
          action: "hr.attendance_notes_updated",
          entityType: "AttendanceRecord",
          entityId: record.id,
          locationId: record.locationId,
          metadata: { notes: cleanNotes },
        });
        return record;
      }

      const scheduledMinutes = computeScheduledMinutesForRecord(
        existing.shiftAssignment,
      );
      const split = computeAttendanceSplit({
        checkInAt: existing.checkInAt,
        checkOutAt: existing.checkOutAt,
        breakMinutes: parsed.data.breakMinutes,
        scheduledMinutes,
      });

      const record = await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          breakMinutes: split.breakMinutes,
          workedMinutes: split.workedMinutes,
          regularMinutes: split.regularMinutes,
          overtimeMinutes: split.overtimeMinutes,
          notes: cleanNotes,
        },
        include: ATTENDANCE_INCLUDE,
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.attendance_updated",
        entityType: "AttendanceRecord",
        entityId: record.id,
        locationId: record.locationId,
        metadata: {
          breakMinutes: split.breakMinutes,
          workedMinutes: split.workedMinutes,
          regularMinutes: split.regularMinutes,
          overtimeMinutes: split.overtimeMinutes,
        },
      });

      return record;
    });

    revalidatePath("/app/asistencia");
    return { ok: true, data: serializeAttendanceRow(updated) };
  } catch (error) {
    if (
      error instanceof AttendanceActionError ||
      error instanceof AttendanceError
    ) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "No pudimos actualizar el registro de asistencia",
    };
  }
}

export async function forceCheckoutAttendanceAction(
  rawInput: ForceCheckoutAttendanceInput,
): Promise<HrActionResult<AttendanceRowDto>> {
  const parsed = forceCheckoutAttendanceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de cierre",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  const cleanNotes =
    parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null;

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.attendanceRecord.findFirst({
        where: { id: parsed.data.attendanceId },
        include: ATTENDANCE_INCLUDE,
      });

      if (!existing) {
        throw new AttendanceActionError("Registro de asistencia no encontrado");
      }

      if (existing.checkOutAt !== null) {
        throw new AttendanceActionError("Este turno ya tiene hora de salida");
      }

      const checkOutAt = parsed.data.checkOutAtIso
        ? new Date(parsed.data.checkOutAtIso)
        : new Date();

      const scheduledMinutes = computeScheduledMinutesForRecord(
        existing.shiftAssignment,
      );
      const split = computeAttendanceSplit({
        checkInAt: existing.checkInAt,
        checkOutAt,
        breakMinutes: parsed.data.breakMinutes,
        scheduledMinutes,
      });

      const mergedNotes = cleanNotes
        ? existing.notes
          ? `${existing.notes} · ${cleanNotes}`
          : cleanNotes
        : existing.notes;

      const record = await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          checkOutAt,
          breakMinutes: split.breakMinutes,
          workedMinutes: split.workedMinutes,
          regularMinutes: split.regularMinutes,
          overtimeMinutes: split.overtimeMinutes,
          outMode: AttendanceCheckOutMode.AUTO_CHECKOUT,
          state: AttendanceRecordState.DRAFT,
          notes: mergedNotes,
        },
        include: ATTENDANCE_INCLUDE,
      });

      if (
        existing.shiftAssignment &&
        existing.shiftAssignment.status !== ShiftAssignmentStatus.CANCELLED
      ) {
        await tx.shiftAssignment.update({
          where: { id: existing.shiftAssignment.id },
          data: { status: ShiftAssignmentStatus.COMPLETED },
        });
      }

      await writeHrAuditLog(tx, ctx, {
        action: "hr.attendance_auto_checkout",
        entityType: "AttendanceRecord",
        entityId: record.id,
        locationId: record.locationId,
        metadata: {
          outMode: AttendanceCheckOutMode.AUTO_CHECKOUT,
          checkOutAtIso: checkOutAt.toISOString(),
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
      updated.employeeId,
    );
    revalidatePath("/reloj");
    revalidatePath("/app/asistencia");
    return { ok: true, data: serializeAttendanceRow(updated) };
  } catch (error) {
    if (
      error instanceof AttendanceActionError ||
      error instanceof AttendanceError
    ) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos cerrar el turno abierto" };
  }
}
