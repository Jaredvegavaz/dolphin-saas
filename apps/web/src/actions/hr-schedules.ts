"use server";

import { revalidatePath } from "next/cache";
import { createId, Prisma, withTenantTransaction } from "@dolphin/db";
import type { ShiftScheduleDto } from "@/components/hr/types";
import { requireTenantContext } from "@/lib/session";
import {
  deleteShiftScheduleSchema,
  shiftScheduleUpsertSchema,
  toggleShiftScheduleSchema,
  type DeleteShiftScheduleInput,
  type ShiftScheduleUpsertInput,
  type ToggleShiftScheduleInput,
} from "@/schemas/hr";
import {
  assertCanManageHr,
  serializeShiftSchedule,
  writeHrAuditLog,
  type HrActionResult,
} from "./hr-shared";

class ScheduleActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleActionError";
  }
}

export async function upsertShiftScheduleAction(
  rawInput: ShiftScheduleUpsertInput,
): Promise<HrActionResult<ShiftScheduleDto>> {
  const parsed = shiftScheduleUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del horario",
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

  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const include = {
        location: { select: { name: true } },
        _count: { select: { assignments: true } },
      } as const;

      if (parsed.data.scheduleId) {
        const existing = await tx.shiftSchedule.findFirst({
          where: { id: parsed.data.scheduleId },
          select: { id: true },
        });
        if (!existing) {
          throw new ScheduleActionError("Horario no encontrado");
        }

        const updated = await tx.shiftSchedule.update({
          where: { id: existing.id },
          data: {
            locationId: parsed.data.locationId,
            name: parsed.data.name,
            startTimeHHMM: parsed.data.startTimeHHMM,
            endTimeHHMM: parsed.data.endTimeHHMM,
            unpaidBreakMinutes: parsed.data.unpaidBreakMinutes,
            daysOfWeek: parsed.data.daysOfWeek,
            isActive: parsed.data.isActive,
          },
          include,
        });

        await writeHrAuditLog(tx, ctx, {
          action: "hr.schedule_updated",
          entityType: "ShiftSchedule",
          entityId: updated.id,
          locationId: updated.locationId,
          metadata: { name: updated.name },
        });

        return updated;
      }

      const created = await tx.shiftSchedule.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: parsed.data.locationId,
          name: parsed.data.name,
          startTimeHHMM: parsed.data.startTimeHHMM,
          endTimeHHMM: parsed.data.endTimeHHMM,
          unpaidBreakMinutes: parsed.data.unpaidBreakMinutes,
          daysOfWeek: parsed.data.daysOfWeek,
          isActive: parsed.data.isActive,
        },
        include,
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.schedule_created",
        entityType: "ShiftSchedule",
        entityId: created.id,
        locationId: created.locationId,
        metadata: { name: created.name },
      });

      return created;
    });

    revalidatePath("/app/asistencia");
    return { ok: true, data: serializeShiftSchedule(saved) };
  } catch (error) {
    if (error instanceof ScheduleActionError) {
      return { ok: false, error: error.message };
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        ok: false,
        error: "Ya existe un horario con ese nombre en esta sucursal",
      };
    }
    return { ok: false, error: "No pudimos guardar el horario" };
  }
}

export async function toggleShiftScheduleAction(
  rawInput: ToggleShiftScheduleInput,
): Promise<HrActionResult<ShiftScheduleDto>> {
  const parsed = toggleShiftScheduleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Solicitud inválida" };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const schedule = await tx.shiftSchedule.update({
        where: { id: parsed.data.scheduleId },
        data: { isActive: parsed.data.isActive },
        include: {
          location: { select: { name: true } },
          _count: { select: { assignments: true } },
        },
      });

      await writeHrAuditLog(tx, ctx, {
        action: schedule.isActive
          ? "hr.schedule_activated"
          : "hr.schedule_paused",
        entityType: "ShiftSchedule",
        entityId: schedule.id,
        locationId: schedule.locationId,
        metadata: { isActive: schedule.isActive },
      });

      return schedule;
    });

    revalidatePath("/app/asistencia");
    return { ok: true, data: serializeShiftSchedule(updated) };
  } catch {
    return { ok: false, error: "No pudimos actualizar el horario" };
  }
}

export async function deleteShiftScheduleAction(
  rawInput: DeleteShiftScheduleInput,
): Promise<HrActionResult<{ scheduleId: string }>> {
  const parsed = deleteShiftScheduleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Horario requerido" };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.shiftSchedule.findFirst({
        where: { id: parsed.data.scheduleId },
        select: { id: true, locationId: true, name: true },
      });
      if (!existing) {
        throw new ScheduleActionError("Horario no encontrado");
      }

      await tx.shiftSchedule.delete({ where: { id: existing.id } });
      await writeHrAuditLog(tx, ctx, {
        action: "hr.schedule_deleted",
        entityType: "ShiftSchedule",
        entityId: existing.id,
        locationId: existing.locationId,
        metadata: { name: existing.name },
      });
    });

    revalidatePath("/app/asistencia");
    return { ok: true, data: { scheduleId: parsed.data.scheduleId } };
  } catch (error) {
    if (error instanceof ScheduleActionError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos eliminar el horario" };
  }
}
