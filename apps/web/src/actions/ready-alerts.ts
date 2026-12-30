"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { withTenantTransaction } from "@dolphin/db";
import { TEST_ALERT_LIMIT, takeAttempt } from "@/lib/attempt-limit";
import { READY_ALERT_URL } from "@/lib/ready-alerts/ready-alert";
import { deliverAlert } from "@/lib/ready-alerts/send-ready-alert";
import { requireTenantContext } from "@/lib/session";
import {
  readyAlertAudienceSchema,
  readyAlertDeviceSchema,
  readyAlertEndpointSchema,
  type ReadyAlertAudienceInput,
  type ReadyAlertDeviceInput,
  type ReadyAlertEndpointInput,
} from "@/schemas/ready-alerts";
import {
  authorizeCatalogAction,
  isPrismaUniqueError,
  writeCatalogAuditLog,
} from "./catalog-shared";
import { hasEffectivePosPermission } from "./pos-engine";

export type ReadyAlertResult = { ok: true } | { ok: false; error: string };

/** Time to lock the phone and see that it rings like that. */
const TEST_DELAY_MS = 5_000;

/** This phone rings for whoever is signed in on it. Repeating it only says it is still in use. */
export async function saveReadyAlertDeviceAction(
  rawInput: ReadyAlertDeviceInput,
): Promise<ReadyAlertResult> {
  const parsed = readyAlertDeviceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const ctx = await requireTenantContext();
  if (!hasEffectivePosPermission(ctx, "canTakeOrders")) {
    return { ok: false, error: "Los avisos son para quien toma pedidos" };
  }
  const organizationId = ctx.organization.id;
  const { endpoint, p256dh, auth } = parsed.data;
  const owner = {
    locationId: ctx.location.id,
    employeeId: ctx.operator?.employeeId ?? null,
    userId: ctx.actorUserId,
    p256dh,
    auth,
    lastSeenAt: new Date(),
  };
  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const { count } = await tx.readyAlertDevice.updateMany({ where: { endpoint }, data: owner });
      if (count === 0) {
        await tx.readyAlertDevice.create({ data: { organizationId, endpoint, ...owner } });
      }
    });
  } catch (error) {
    // Two tabs of the same phone at once: the other one already saved it.
    if (!isPrismaUniqueError(error)) throw error;
  }
  return { ok: true };
}

export async function removeReadyAlertDeviceAction(
  rawInput: ReadyAlertEndpointInput,
): Promise<ReadyAlertResult> {
  const parsed = readyAlertEndpointSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Datos inválidos" };
  const ctx = await requireTenantContext();
  await withTenantTransaction(ctx.tenantCtx, (tx) =>
    tx.readyAlertDevice.deleteMany({ where: { endpoint: parsed.data.endpoint } }),
  );
  return { ok: true };
}

export async function sendTestReadyAlertAction(
  rawInput: ReadyAlertEndpointInput,
): Promise<ReadyAlertResult> {
  const parsed = readyAlertEndpointSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Datos inválidos" };
  const ctx = await requireTenantContext();
  const attempt = takeAttempt(TEST_ALERT_LIMIT, `${ctx.organization.id}:${parsed.data.endpoint}`);
  if (!attempt.ok) return attempt;
  const device = await withTenantTransaction(ctx.tenantCtx, (tx) =>
    tx.readyAlertDevice.findFirst({
      where: { endpoint: parsed.data.endpoint, locationId: ctx.location.id },
    }),
  );
  if (!device) return { ok: false, error: "Enciende primero los avisos en este teléfono" };
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, TEST_DELAY_MS));
    await deliverAlert(ctx.tenantCtx, [device], {
      title: "Listo: prueba",
      body: "Así te avisa la cocina cuando un pedido está listo.",
      tag: "ready-test",
      url: READY_ALERT_URL,
    });
  });
  return { ok: true };
}

export async function setReadyAlertAudienceAction(
  rawInput: ReadyAlertAudienceInput,
): Promise<ReadyAlertResult> {
  const parsed = readyAlertAudienceSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida" };
  const authorized = await authorizeCatalogAction(
    "manage",
    "No tienes permisos para cambiar los avisos",
  );
  if (!authorized.ok) return authorized;
  const { ctx } = authorized;
  const { audience } = parsed.data;
  await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    await tx.location.update({
      where: { id: ctx.location.id },
      data: { readyAlertAudience: audience },
    });
    await writeCatalogAuditLog(tx, ctx, {
      action: "ready_alerts.audience_changed",
      entityType: "Location",
      entityId: ctx.location.id,
      metadata: { audience },
    });
  });
  revalidatePath("/app/cocinas");
  revalidatePath("/meseros");
  return { ok: true };
}
