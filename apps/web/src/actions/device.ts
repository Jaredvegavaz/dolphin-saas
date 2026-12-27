"use server";

import { headers } from "next/headers";
import { createId, withTenantTransaction } from "@dolphin/db";
import { DOLPHIN_APPS } from "@/lib/apps";
import { auth } from "@/lib/auth";
import { signInPathFor } from "@/lib/device";
import { forgetDevice, rememberDevice } from "@/lib/device-cookie";
import { clearOperatorCookie } from "@/lib/operator-pin";
import { canUseMainMenu } from "@/components/shell/nav-items";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import { clearStaffSessionCookie } from "@/lib/staff-session-cookies";
import { deviceUseSchema, type DeviceUseInput } from "@/schemas/device";

export type DeviceActionResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

const NOT_ALLOWED = {
  ok: false,
  error: "Pide a tu gerente que configure este equipo",
} as const;

function canSetUpDevice(ctx: TenantSessionContext): boolean {
  return canUseMainMenu(ctx.memberRole) && ctx.memberRole !== "waiter";
}

async function auditDevice(ctx: TenantSessionContext, use: string | null): Promise<void> {
  await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    await tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        actorUserId: ctx.actorUserId,
        actorEmployeeId: ctx.operator?.employeeId ?? null,
        action: use ? "device.configured" : "device.cleared",
        entityType: "Location",
        entityId: ctx.location.id,
        metadata: { use },
      },
    });
  });
}

/** Leaves this browser opening one screen, and optionally hands it over to the team. */
export async function saveDeviceUseAction(rawInput: DeviceUseInput): Promise<DeviceActionResult> {
  const parsed = deviceUseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos" };
  }
  const ctx = await requireTenantContext();
  if (!canSetUpDevice(ctx)) return NOT_ALLOWED;

  const { use, signOut } = parsed.data;
  await rememberDevice({ slug: ctx.organization.slug, use });
  await auditDevice(ctx, use);

  const { path } = DOLPHIN_APPS[use];
  if (!signOut) return { ok: true, redirectTo: path };

  await clearOperatorCookie();
  await clearStaffSessionCookie();
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  return { ok: true, redirectTo: signInPathFor(path) };
}

/** Back to a personal device: whoever signs in decides what it shows. */
export async function clearDeviceUseAction(): Promise<DeviceActionResult> {
  const ctx = await requireTenantContext();
  if (!canSetUpDevice(ctx)) return NOT_ALLOWED;
  await forgetDevice();
  await auditDevice(ctx, null);
  return { ok: true, redirectTo: "/app/configuracion" };
}
