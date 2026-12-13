"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import {
  snoozeItemSchema,
  unsnoozeItemSchema,
  type SnoozeItemInput,
  type UnsnoozeItemInput,
} from "@/schemas/catalog";
import {
  authorizeCatalogAction,
  computeSnoozeEndsAt,
  revalidateCatalogPaths,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";

export async function snoozeMenuItemAction(
  rawInput: SnoozeItemInput,
): Promise<CatalogActionResult<{ snoozeId: string; endsAt: string | null }>> {
  const parsed = snoozeItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }

  const auth = await authorizeCatalogAction(
    "snooze",
    "No tienes permisos para marcar platillos como agotados",
  );
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const { menuItemId, duration, reason } = parsed.data;
  const now = new Date();
  const endsAt = computeSnoozeEndsAt(duration, ctx.location.timezone, now);

  try {
    const snooze = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const item = await tx.menuItem.findFirst({
        where: { id: menuItemId },
        select: { id: true, name: true },
      });
      if (!item) throw new Error("ITEM_NOT_FOUND");

      await tx.itemSnooze.updateMany({
        where: {
          locationId: ctx.location.id,
          menuItemId,
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
        data: { endsAt: now },
      });

      const created = await tx.itemSnooze.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          menuItemId,
          reason,
          startsAt: now,
          endsAt,
          createdByUserId: ctx.actorUserId,
        },
        select: { id: true, endsAt: true },
      });

      await writeCatalogAuditLog(tx, ctx, {
        action: "catalog.item_snoozed",
        entityType: "ItemSnooze",
        entityId: created.id,
        metadata: {
          menuItemId,
          itemName: item.name,
          duration,
          reason,
          endsAt: endsAt ? endsAt.toISOString() : null,
        },
      });

      return created;
    });

    revalidateCatalogPaths();
    return {
      ok: true,
      data: {
        snoozeId: snooze.id,
        endsAt: snooze.endsAt ? snooze.endsAt.toISOString() : null,
      },
    };
  } catch {
    return { ok: false, error: "No pudimos marcar el platillo como agotado" };
  }
}

export async function unsnoozeMenuItemAction(
  rawInput: UnsnoozeItemInput,
): Promise<CatalogActionResult<{ clearedCount: number }>> {
  const parsed = unsnoozeItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }

  const auth = await authorizeCatalogAction(
    "snooze",
    "No tienes permisos para rehabilitar platillos agotados",
  );
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const { menuItemId } = parsed.data;
  const now = new Date();

  try {
    const cleared = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const result = await tx.itemSnooze.updateMany({
        where: {
          locationId: ctx.location.id,
          menuItemId,
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
        data: { endsAt: now },
      });

      await writeCatalogAuditLog(tx, ctx, {
        action: "catalog.item_unsnoozed",
        entityType: "MenuItem",
        entityId: menuItemId,
        metadata: { clearedCount: result.count },
      });

      return result.count;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { clearedCount: cleared } };
  } catch {
    return { ok: false, error: "No pudimos rehabilitar el platillo" };
  }
}
