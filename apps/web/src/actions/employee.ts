"use server";

import { revalidatePath } from "next/cache";
import {
  assertMemberPermission,
  createId,
  PermissionDeniedError,
  Prisma,
  withTenantTransaction,
} from "@dolphin/db";
import { clearOperatorCookie, hashEmployeePin } from "@/lib/operator-pin";
import { requireTenantContext } from "@/lib/session";
import { computePinLookupHash } from "@/lib/staff-session";
import { clearStaffSessionCookie } from "@/lib/staff-session-cookies";
import {
  createEmployeeSchema,
  resetEmployeePinSchema,
  toggleEmployeeActiveSchema,
  type CreateEmployeeInput,
  type ResetEmployeePinInput,
  type ToggleEmployeeActiveInput,
} from "@/schemas/employee";

export type EmployeeActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const DUPLICATE_PIN_ERROR =
  "Este PIN ya está asignado a otro empleado. Elige otro.";

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function createEmployeeAction(
  rawInput: CreateEmployeeInput,
): Promise<EmployeeActionResult<{ employeeId: string }>> {
  const parsed = createEmployeeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del empleado",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageTeam");
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para administrar personal",
      };
    }
    throw error;
  }

  const { fullName, posRole, locationId, pin, email, phone } = parsed.data;
  const pinHash = await hashEmployeePin(pin);
  const pinLookupHash = computePinLookupHash(ctx.organization.id, pin);
  const badgeCode = `EMP-${createId().slice(-6).toUpperCase()}`;

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existingWithPin = await tx.employee.findFirst({
        where: { pinLookupHash },
        select: { id: true },
      });
      if (existingWithPin) {
        return { duplicatePin: true as const };
      }

      const created = await tx.employee.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId,
          fullName,
          email: email && email.length > 0 ? email : null,
          phone: phone && phone.length > 0 ? phone : null,
          pinHash,
          pinLookupHash,
          sessionVersion: 1,
          badgeCode,
          posRole,
          isActive: true,
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "employee.created",
          entityType: "Employee",
          entityId: created.id,
          metadata: { fullName, posRole, locationId },
        },
      });

      return { duplicatePin: false as const, employeeId: created.id };
    });

    if (result.duplicatePin) {
      return { ok: false, error: DUPLICATE_PIN_ERROR };
    }

    revalidatePath("/app/equipo");
    revalidatePath("/app");
    return { ok: true, data: { employeeId: result.employeeId } };
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return { ok: false, error: DUPLICATE_PIN_ERROR };
    }
    return {
      ok: false,
      error: "No pudimos registrar al empleado. Verifica la sucursal.",
    };
  }
}

export async function resetEmployeePinAction(
  rawInput: ResetEmployeePinInput,
): Promise<EmployeeActionResult<{ employeeId: string }>> {
  const parsed = resetEmployeePinSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "El PIN ingresado no es válido",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageTeam");
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para cambiar el PIN del personal",
      };
    }
    throw error;
  }

  const { employeeId, pin } = parsed.data;
  const pinHash = await hashEmployeePin(pin);
  const pinLookupHash = computePinLookupHash(ctx.organization.id, pin);

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const conflict = await tx.employee.findFirst({
        where: {
          pinLookupHash,
          id: { not: employeeId },
        },
        select: { id: true },
      });
      if (conflict) {
        return { duplicatePin: true as const };
      }

      const employee = await tx.employee.update({
        where: { id: employeeId },
        data: {
          pinHash,
          pinLookupHash,
          sessionVersion: { increment: 1 },
        },
        select: { id: true, locationId: true },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: employee.locationId,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "employee.pin_reset",
          entityType: "Employee",
          entityId: employee.id,
          metadata: {},
        },
      });

      return { duplicatePin: false as const, employeeId: employee.id };
    });

    if (result.duplicatePin) {
      return { ok: false, error: DUPLICATE_PIN_ERROR };
    }

    if (ctx.isStaffSession && ctx.operator?.employeeId === result.employeeId) {
      await clearStaffSessionCookie();
      await clearOperatorCookie();
    }

    revalidatePath("/app/equipo");
    return { ok: true, data: { employeeId: result.employeeId } };
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return { ok: false, error: DUPLICATE_PIN_ERROR };
    }
    return {
      ok: false,
      error: "No pudimos actualizar el PIN del empleado",
    };
  }
}

export async function toggleEmployeeActiveAction(
  rawInput: ToggleEmployeeActiveInput,
): Promise<EmployeeActionResult<{ employeeId: string; isActive: boolean }>> {
  const parsed = toggleEmployeeActiveSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageTeam");
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para activar o desactivar personal",
      };
    }
    throw error;
  }

  const { employeeId, isActive } = parsed.data;

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const employee = await tx.employee.update({
        where: { id: employeeId },
        data: isActive
          ? { isActive: true }
          : {
              isActive: false,
              sessionVersion: { increment: 1 },
            },
        select: { id: true, locationId: true, isActive: true },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: employee.locationId,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: isActive ? "employee.activated" : "employee.deactivated",
          entityType: "Employee",
          entityId: employee.id,
          metadata: { isActive },
        },
      });

      return employee;
    });

    if (!updated.isActive && ctx.operator?.employeeId === updated.id) {
      await clearOperatorCookie();
      if (ctx.isStaffSession) {
        await clearStaffSessionCookie();
      }
    }

    revalidatePath("/app/equipo");
    revalidatePath("/app");
    return {
      ok: true,
      data: { employeeId: updated.id, isActive: updated.isActive },
    };
  } catch {
    return {
      ok: false,
      error: "No pudimos actualizar el estado del empleado",
    };
  }
}
