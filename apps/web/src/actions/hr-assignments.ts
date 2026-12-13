"use server";

import { revalidatePath } from "next/cache";
import { createId, ShiftAssignmentStatus, withTenantTransaction } from "@dolphin/db";
import type { ShiftAssignmentDto } from "@/components/hr/types";
import { requireTenantContext } from "@/lib/session";
import {
  buildShiftDateTimeBounds,
  createShiftAssignmentSchema,
  deleteShiftAssignmentSchema,
  updateShiftAssignmentStatusSchema,
  type CreateShiftAssignmentInput,
  type DeleteShiftAssignmentInput,
  type UpdateShiftAssignmentStatusInput,
} from "@/schemas/hr";
import {
  assertCanManageHr,
  resolveLocationTimezone,
  serializeShiftAssignment,
  writeHrAuditLog,
  type HrActionResult,
} from "./hr-shared";

class AssignmentActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssignmentActionError";
  }
}

export async function createShiftAssignmentAction(
  rawInput: CreateShiftAssignmentInput,
): Promise<HrActionResult<ShiftAssignmentDto>> {
  const parsed = createShiftAssignmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del turno",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  const locationExists = ctx.locations.some(
    (loc) => loc.id === parsed.data.locationId,
  );
  if (!locationExists) {
    return { ok: false, error: "Sucursal no válida" };
  }

  const timeZone = resolveLocationTimezone(ctx, parsed.data.locationId);
  const { shiftDate, startsAt, endsAt } = buildShiftDateTimeBounds(
    parsed.data.shiftDate,
    parsed.data.startTimeHHMM,
    parsed.data.endTimeHHMM,
    timeZone,
  );

  const scheduleId =
    parsed.data.scheduleId && parsed.data.scheduleId.length > 0
      ? parsed.data.scheduleId
      : null;

  try {
    const created = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const employee = await tx.employee.findFirst({
        where: { id: parsed.data.employeeId, isActive: true },
        select: { id: true },
      });
      if (!employee) {
        throw new AssignmentActionError("Colaborador no encontrado o inactivo");
      }

      if (scheduleId) {
        const schedule = await tx.shiftSchedule.findFirst({
          where: { id: scheduleId },
          select: { id: true },
        });
        if (!schedule) {
          throw new AssignmentActionError("La plantilla de horario no existe");
        }
      }

      const assignment = await tx.shiftAssignment.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: parsed.data.locationId,
          employeeId: parsed.data.employeeId,
          scheduleId,
          shiftDate,
          startsAt,
          endsAt,
          unpaidBreakMinutes: parsed.data.unpaidBreakMinutes,
          status: ShiftAssignmentStatus.SCHEDULED,
        },
        include: {
          location: { select: { name: true } },
          employee: { select: { fullName: true, posRole: true } },
          schedule: { select: { name: true } },
        },
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.assignment_created",
        entityType: "ShiftAssignment",
        entityId: assignment.id,
        locationId: assignment.locationId,
        metadata: {
          employeeId: assignment.employeeId,
          shiftDate: parsed.data.shiftDate,
          scheduleId,
        },
      });

      return assignment;
    });

    revalidatePath("/reloj");
    revalidatePath("/app/asistencia");
    return { ok: true, data: serializeShiftAssignment(created) };
  } catch (error) {
    if (error instanceof AssignmentActionError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos asignar el turno" };
  }
}

export async function updateShiftAssignmentStatusAction(
  rawInput: UpdateShiftAssignmentStatusInput,
): Promise<HrActionResult<ShiftAssignmentDto>> {
  const parsed = updateShiftAssignmentStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Estado de turno inválido" };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const assignment = await tx.shiftAssignment.update({
        where: { id: parsed.data.assignmentId },
        data: { status: parsed.data.status },
        include: {
          location: { select: { name: true } },
          employee: { select: { fullName: true, posRole: true } },
          schedule: { select: { name: true } },
        },
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.assignment_status_updated",
        entityType: "ShiftAssignment",
        entityId: assignment.id,
        locationId: assignment.locationId,
        metadata: { status: parsed.data.status },
      });

      return assignment;
    });

    revalidatePath("/reloj");
    revalidatePath("/app/asistencia");
    return { ok: true, data: serializeShiftAssignment(updated) };
  } catch {
    return { ok: false, error: "No pudimos actualizar el turno" };
  }
}

export async function deleteShiftAssignmentAction(
  rawInput: DeleteShiftAssignmentInput,
): Promise<HrActionResult<{ assignmentId: string }>> {
  const parsed = deleteShiftAssignmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Turno requerido" };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.shiftAssignment.findFirst({
        where: { id: parsed.data.assignmentId },
        select: { id: true, locationId: true },
      });
      if (!existing) {
        throw new AssignmentActionError("Turno asignado no encontrado");
      }

      await tx.shiftAssignment.delete({ where: { id: existing.id } });
      await writeHrAuditLog(tx, ctx, {
        action: "hr.assignment_deleted",
        entityType: "ShiftAssignment",
        entityId: existing.id,
        locationId: existing.locationId,
        metadata: {},
      });
    });

    revalidatePath("/reloj");
    revalidatePath("/app/asistencia");
    return { ok: true, data: { assignmentId: parsed.data.assignmentId } };
  } catch (error) {
    if (error instanceof AssignmentActionError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos eliminar el turno asignado" };
  }
}
