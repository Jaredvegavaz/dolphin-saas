"use server";

import { revalidatePath } from "next/cache";
import { createId, withTenantTransaction, type TenantTxClient } from "@dolphin/db";
import { worksInKitchen } from "@/components/lineup/types";
import { handOverDishes } from "@/lib/kitchen-assignment";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import { buildShiftDateTimeBounds } from "@/schemas/hr";
import {
  removeLineupShiftSchema,
  saveLineupShiftSchema,
  setLineupKitchenSchema,
  type RemoveLineupShiftInput,
  type SaveLineupShiftInput,
  type SetLineupKitchenInput,
} from "@/schemas/lineup";
import { canManageCatalogContext } from "./catalog-shared";
import { writeHrAuditLog } from "./hr-shared";

export type LineupActionResult = { ok: true } | { ok: false; error: string };

class LineupError extends Error {}

/**
 * Whoever manages the kitchens also decides who works in them. `change` returns whose shift it was.
 */
async function runLineupChange(
  change: (tx: TenantTxClient, ctx: TenantSessionContext) => Promise<string>,
): Promise<LineupActionResult> {
  const ctx = await requireTenantContext();
  if (!canManageCatalogContext(ctx)) {
    return { ok: false, error: "Solo un gerente puede cambiar la alineación" };
  }
  try {
    const employeeId = await withTenantTransaction(ctx.tenantCtx, (tx) => change(tx, ctx));
    await handOverDishes(
      ctx.tenantCtx,
      { organizationId: ctx.organization.id, locationId: ctx.location.id },
      employeeId,
    );
  } catch (error) {
    if (error instanceof LineupError) return { ok: false, error: error.message };
    return { ok: false, error: "No pudimos guardar el cambio. Intenta de nuevo." };
  }
  revalidatePath("/app/alineacion");
  revalidatePath("/app/asistencia");
  revalidatePath("/reloj");
  return { ok: true };
}

async function findShift(tx: TenantTxClient, ctx: TenantSessionContext, assignmentId: string) {
  const shift = await tx.shiftAssignment.findFirst({
    where: { id: assignmentId, locationId: ctx.location.id },
    select: {
      id: true,
      employeeId: true,
      employee: { select: { posRole: true } },
      _count: { select: { attendanceRecords: true } },
    },
  });
  if (!shift) throw new LineupError("Ese turno ya no existe. Actualiza la pantalla.");
  return shift;
}

export async function saveLineupShiftAction(
  rawInput: SaveLineupShiftInput,
): Promise<LineupActionResult> {
  const parsed = saveLineupShiftSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa el turno" };
  }
  const { employeeId, shiftDate, assignmentId, shift } = parsed.data;

  return runLineupChange(async (tx, ctx) => {
    const schedule =
      "scheduleId" in shift
        ? await tx.shiftSchedule.findFirst({
            where: { id: shift.scheduleId, locationId: ctx.location.id, isActive: true },
          })
        : null;
    if ("scheduleId" in shift && !schedule) throw new LineupError("Ese horario ya no existe");

    const times = "scheduleId" in shift ? schedule! : shift;
    const bounds = buildShiftDateTimeBounds(
      shiftDate,
      times.startTimeHHMM,
      times.endTimeHHMM,
      ctx.location.timezone,
    );
    const overlapping = await tx.shiftAssignment.findFirst({
      where: {
        employeeId,
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        startsAt: { lt: bounds.endsAt },
        endsAt: { gt: bounds.startsAt },
        ...(assignmentId ? { id: { not: assignmentId } } : {}),
      },
      select: { id: true },
    });
    if (overlapping) throw new LineupError("Ya tiene otro turno a esa hora");

    const data = {
      ...bounds,
      scheduleId: schedule?.id ?? null,
      ...(schedule ? { unpaidBreakMinutes: schedule.unpaidBreakMinutes } : {}),
    };
    let savedId = assignmentId;
    if (assignmentId) {
      const existing = await findShift(tx, ctx, assignmentId);
      if (existing.employeeId !== employeeId) throw new LineupError("Turno inválido");
      await tx.shiftAssignment.update({ where: { id: assignmentId }, data });
    } else {
      const employee = await tx.employee.findFirst({
        where: { id: employeeId, isActive: true },
        select: { id: true },
      });
      if (!employee) throw new LineupError("Colaborador no encontrado o inactivo");
      savedId = createId();
      await tx.shiftAssignment.create({
        data: {
          id: savedId,
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          employeeId,
          ...data,
        },
      });
    }
    await writeHrAuditLog(tx, ctx, {
      action: assignmentId ? "hr.lineup_shift_changed" : "hr.assignment_created",
      entityType: "ShiftAssignment",
      entityId: savedId!,
      locationId: ctx.location.id,
      metadata: { employeeId, shiftDate, scheduleId: data.scheduleId },
    });
    return employeeId;
  });
}

export async function setLineupKitchenAction(
  rawInput: SetLineupKitchenInput,
): Promise<LineupActionResult> {
  const parsed = setLineupKitchenSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Cocina inválida" };
  const { assignmentId, kitchenStationId } = parsed.data;

  return runLineupChange(async (tx, ctx) => {
    const shift = await findShift(tx, ctx, assignmentId);
    if (kitchenStationId) {
      if (!worksInKitchen(shift.employee.posRole)) {
        throw new LineupError("Solo el personal de cocina puede tener una cocina");
      }
      const station = await tx.kitchenStation.findFirst({
        where: { id: kitchenStationId, locationId: ctx.location.id, isActive: true },
        select: { id: true },
      });
      if (!station) throw new LineupError("Esa cocina ya no está activa");
    }
    await tx.shiftAssignment.update({ where: { id: assignmentId }, data: { kitchenStationId } });
    await writeHrAuditLog(tx, ctx, {
      action: "hr.lineup_kitchen_changed",
      entityType: "ShiftAssignment",
      entityId: assignmentId,
      locationId: ctx.location.id,
      metadata: { employeeId: shift.employeeId, kitchenStationId },
    });
    return shift.employeeId;
  });
}

export async function removeLineupShiftAction(
  rawInput: RemoveLineupShiftInput,
): Promise<LineupActionResult> {
  const parsed = removeLineupShiftSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Turno inválido" };

  return runLineupChange(async (tx, ctx) => {
    const shift = await findShift(tx, ctx, parsed.data.assignmentId);
    if (shift._count.attendanceRecords > 0) {
      throw new LineupError("Ya checó su entrada, así que no se puede quitar el turno");
    }
    await tx.shiftAssignment.delete({ where: { id: shift.id } });
    await writeHrAuditLog(tx, ctx, {
      action: "hr.assignment_deleted",
      entityType: "ShiftAssignment",
      entityId: shift.id,
      locationId: ctx.location.id,
      metadata: { employeeId: shift.employeeId },
    });
    return shift.employeeId;
  });
}
