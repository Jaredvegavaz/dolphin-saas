"use server";

import { revalidatePath } from "next/cache";
import {
  assertMemberPermission,
  createId,
  getTenantDb,
  PermissionDeniedError,
  prisma,
  withTenantTransaction,
} from "@dolphin/db";
import { setUpNewBranch } from "@/lib/branch-setup";
import { setOperatorCookie } from "@/lib/operator-pin";
import { requireTenantContext, type LocationSummary } from "@/lib/session";
import { setStaffSessionCookie } from "@/lib/staff-session-cookies";
import {
  createBranchSchema,
  switchBranchSchema,
  toggleBranchOpenSchema,
  type CreateBranchInput,
  type SwitchBranchInput,
  type ToggleBranchOpenInput,
} from "@/schemas/branch";
import { slugifyRestaurant } from "@/schemas/onboarding";

export type BranchActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function switchBranchAction(
  rawInput: SwitchBranchInput,
): Promise<BranchActionResult<{ locationId: string }>> {
  const parsed = switchBranchSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Sucursal inválida",
    };
  }

  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);

  const target = await db.location.findFirst({
    where: { id: parsed.data.locationId },
    select: { id: true },
  });

  if (!target) {
    return {
      ok: false,
      error: "No encontramos esa sucursal en tu restaurante",
    };
  }

  if (ctx.isStaffSession && ctx.operator) {
    const emp = await db.employee.findFirst({
      where: { id: ctx.operator.employeeId, isActive: true },
      select: { sessionVersion: true },
    });
    if (emp) {
      await setStaffSessionCookie({
        employeeId: ctx.operator.employeeId,
        organizationId: ctx.organization.id,
        locationId: target.id,
        sessionVersion: emp.sessionVersion,
      });
      await setOperatorCookie({
        employeeId: ctx.operator.employeeId,
        organizationId: ctx.organization.id,
        locationId: target.id,
        posRole: ctx.operator.posRole,
      });
    }
  } else {
    await prisma.session.update({
      where: { id: ctx.sessionId },
      data: { activeLocationId: target.id },
    });
  }

  revalidatePath("/app", "layout");
  return { ok: true, data: { locationId: target.id } };
}

export async function createBranchAction(
  rawInput: CreateBranchInput,
): Promise<BranchActionResult<LocationSummary>> {
  const parsed = createBranchSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de la sucursal",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageTeam");
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "Solo propietarios o administradores pueden crear sucursales",
      };
    }
    throw error;
  }

  const { name, postalCode, taxZone, address, phone } = parsed.data;
  const baseSlug = slugifyRestaurant(name) || "sucursal";
  const timezone =
    taxZone === "BORDER_8" ? "America/Tijuana" : "America/Mexico_City";

  const db = getTenantDb(ctx.tenantCtx);
  const existingSlug = await db.location.findFirst({
    where: { slug: baseSlug },
    select: { id: true },
  });
  const finalSlug = existingSlug
    ? `${baseSlug}-${createId().slice(-4)}`
    : baseSlug;

  const created = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    const location = await tx.location.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        name,
        slug: finalSlug,
        postalCode,
        taxZone,
        address: address && address.length > 0 ? address : null,
        phone: phone && phone.length > 0 ? phone : null,
        timezone,
        isPrimary: false,
        isOpen: true,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        postalCode: true,
        address: true,
        phone: true,
        ticketHeader: true,
        ticketFooter: true,
        timezone: true,
        taxZone: true,
        isOpen: true,
        isPrimary: true,
      },
    });

    await setUpNewBranch(tx, {
      organizationId: ctx.organization.id,
      locationId: location.id,
      taxZone,
    });

    await tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: location.id,
        actorUserId: ctx.actorUserId,
        actorEmployeeId: ctx.operator?.employeeId ?? null,
        action: "location.created",
        entityType: "Location",
        entityId: location.id,
        metadata: {
          name: location.name,
          taxZone: location.taxZone,
          postalCode: location.postalCode,
        },
      },
    });

    return location;
  });

  await prisma.session.update({
    where: { id: ctx.sessionId },
    data: { activeLocationId: created.id },
  });

  revalidatePath("/app", "layout");
  return { ok: true, data: created };
}

export async function toggleBranchOpenAction(
  rawInput: ToggleBranchOpenInput,
): Promise<BranchActionResult<{ isOpen: boolean }>> {
  const parsed = toggleBranchOpenSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canOpenCloseShift");
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para abrir o cerrar la sucursal",
      };
    }
    throw error;
  }

  const { locationId, isOpen } = parsed.data;
  const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    const location = await tx.location.update({
      where: { id: locationId },
      data: { isOpen },
      select: { id: true, isOpen: true },
    });

    await tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: location.id,
        actorUserId: ctx.actorUserId,
        actorEmployeeId: ctx.operator?.employeeId ?? null,
        action: isOpen ? "location.opened" : "location.closed",
        entityType: "Location",
        entityId: location.id,
        metadata: { isOpen },
      },
    });

    return location;
  });

  revalidatePath("/app", "layout");
  return { ok: true, data: { isOpen: updated.isOpen } };
}
