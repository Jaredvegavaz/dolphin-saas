"use server";

import { revalidatePath } from "next/cache";
import { AttendanceRecordState, withTenantTransaction } from "@dolphin/db";
import { AttendanceError, computeAttendanceSplit } from "@dolphin/domain";
import type { AttendanceRowDto } from "@/components/hr/types";
import { requireTenantContext } from "@/lib/session";
import {
  bulkValidateAttendanceSchema,
  refuseAttendanceSchema,
  validateAttendanceSchema,
  type BulkValidateAttendanceInput,
  type RefuseAttendanceInput,
  type ValidateAttendanceInput,
} from "@/schemas/hr";
import {
  ATTENDANCE_INCLUDE,
  assertCanManageHr,
  computeScheduledMinutesForRecord,
  serializeAttendanceRow,
  writeHrAuditLog,
  type HrActionResult,
} from "./hr-shared";

class AttendanceApprovalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttendanceApprovalError";
  }
}

export async function validateAttendanceAction(
  rawInput: ValidateAttendanceInput,
): Promise<HrActionResult<AttendanceRowDto>> {
  const parsed = validateAttendanceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.attendanceRecord.findFirst({
        where: { id: parsed.data.attendanceId },
        include: ATTENDANCE_INCLUDE,
      });

      if (!existing) {
        throw new AttendanceApprovalError("Registro de asistencia no encontrado");
      }

      if (!existing.checkOutAt) {
        throw new AttendanceApprovalError(
          "No puedes validar un turno abierto; cierra la salida primero",
        );
      }

      const nextBreak = parsed.data.breakMinutes ?? existing.breakMinutes;
      const scheduledMinutes = computeScheduledMinutesForRecord(
        existing.shiftAssignment,
      );
      const split = computeAttendanceSplit({
        checkInAt: existing.checkInAt,
        checkOutAt: existing.checkOutAt,
        breakMinutes: nextBreak,
        scheduledMinutes,
      });

      const nextNotes =
        parsed.data.notes !== undefined
          ? parsed.data.notes.length > 0
            ? parsed.data.notes
            : null
          : existing.notes;

      const record = await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          breakMinutes: split.breakMinutes,
          workedMinutes: split.workedMinutes,
          regularMinutes: split.regularMinutes,
          overtimeMinutes: split.overtimeMinutes,
          notes: nextNotes,
          state: AttendanceRecordState.VALIDATED,
          validatedByUserId: ctx.actorUserId,
          validatedAt: new Date(),
        },
        include: ATTENDANCE_INCLUDE,
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.attendance_validated",
        entityType: "AttendanceRecord",
        entityId: record.id,
        locationId: record.locationId,
        metadata: {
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
      error instanceof AttendanceApprovalError ||
      error instanceof AttendanceError
    ) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos validar la asistencia" };
  }
}

export async function bulkValidateAttendanceAction(
  rawInput: BulkValidateAttendanceInput,
): Promise<
  HrActionResult<{
    validatedIds: string[];
    skippedCount: number;
    updatedRows: AttendanceRowDto[];
  }>
> {
  const parsed = bulkValidateAttendanceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Selecciona asistencias válidas",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const candidates = await tx.attendanceRecord.findMany({
        where: {
          id: { in: parsed.data.attendanceIds },
          checkOutAt: { not: null },
          state: {
            in: [AttendanceRecordState.DRAFT, AttendanceRecordState.REFUSED],
          },
        },
        select: { id: true, locationId: true },
      });

      if (candidates.length === 0) {
        throw new AttendanceApprovalError(
          "No hay asistencias cerradas en borrador listas para validar",
        );
      }

      const now = new Date();
      const validatedIds = candidates.map((c) => c.id);

      await tx.attendanceRecord.updateMany({
        where: { id: { in: validatedIds } },
        data: {
          state: AttendanceRecordState.VALIDATED,
          validatedByUserId: ctx.actorUserId,
          validatedAt: now,
        },
      });

      const updatedRows = await tx.attendanceRecord.findMany({
        where: { id: { in: validatedIds } },
        include: ATTENDANCE_INCLUDE,
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.attendance_bulk_validated",
        entityType: "AttendanceRecord",
        entityId: validatedIds[0]!,
        metadata: {
          count: validatedIds.length,
          attendanceIds: validatedIds,
        },
      });

      return {
        validatedIds,
        skippedCount: parsed.data.attendanceIds.length - validatedIds.length,
        updatedRows: updatedRows.map(serializeAttendanceRow),
      };
    });

    revalidatePath("/app/asistencia");
    return { ok: true, data: result };
  } catch (error) {
    if (error instanceof AttendanceApprovalError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos validar las asistencias" };
  }
}

export async function refuseAttendanceAction(
  rawInput: RefuseAttendanceInput,
): Promise<HrActionResult<AttendanceRowDto>> {
  const parsed = refuseAttendanceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Indica el motivo del rechazo",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.attendanceRecord.findFirst({
        where: { id: parsed.data.attendanceId },
        select: { id: true, checkOutAt: true, locationId: true },
      });

      if (!existing) {
        throw new AttendanceApprovalError("Registro de asistencia no encontrado");
      }

      if (!existing.checkOutAt) {
        throw new AttendanceApprovalError(
          "Cierra el turno abierto antes de rechazar el registro",
        );
      }

      const record = await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          state: AttendanceRecordState.REFUSED,
          notes: parsed.data.notes,
          validatedByUserId: ctx.actorUserId,
          validatedAt: new Date(),
        },
        include: ATTENDANCE_INCLUDE,
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.attendance_refused",
        entityType: "AttendanceRecord",
        entityId: record.id,
        locationId: record.locationId,
        metadata: { notes: parsed.data.notes },
      });

      return record;
    });

    revalidatePath("/app/asistencia");
    return { ok: true, data: serializeAttendanceRow(updated) };
  } catch (error) {
    if (error instanceof AttendanceApprovalError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos rechazar la asistencia" };
  }
}
