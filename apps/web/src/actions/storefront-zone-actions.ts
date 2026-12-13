"use server";

import { revalidatePath } from "next/cache";
import {
  assertMemberPermission,
  createId,
  PermissionDeniedError,
  withTenantTransaction,
} from "@dolphin/db";
import type { StorefrontActionResult } from "@/components/storefront/types";
import type { DeliveryZoneRule } from "@/lib/storefront/delivery-zones";
import { requireTenantContext } from "@/lib/session";
import {
  deliveryZoneDeleteSchema,
  deliveryZoneUpsertSchema,
  type DeliveryZoneDeleteInput,
  type DeliveryZoneUpsertInput,
} from "@/schemas/storefront";

export async function upsertDeliveryZoneAction(
  rawInput: DeliveryZoneUpsertInput,
): Promise<StorefrontActionResult<{ zone: DeliveryZoneRule }>> {
  const parsed = deliveryZoneUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Zona de entrega inválida",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para administrar zonas de entrega",
      };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const duplicate = await tx.deliveryZone.findFirst({
        where: {
          locationId: ctx.location.id,
          name: { equals: parsed.data.name, mode: "insensitive" },
          ...(parsed.data.id ? { id: { not: parsed.data.id } } : {}),
        },
        select: { id: true },
      });
      if (duplicate) {
        return {
          error: `Ya existe una zona llamada "${parsed.data.name}" en esta sucursal` as const,
        };
      }

      const data = {
        name: parsed.data.name,
        postalCodes: Array.from(new Set(parsed.data.postalCodes)),
        feeCents: parsed.data.feeCents,
        freeDeliveryOverCents: parsed.data.freeDeliveryOverCents ?? null,
        minOrderCents: parsed.data.minOrderCents,
        estimatedMinutes: parsed.data.estimatedMinutes,
        isActive: parsed.data.isActive,
      };

      let saved;
      if (parsed.data.id) {
        const existing = await tx.deliveryZone.findFirst({
          where: { id: parsed.data.id, locationId: ctx.location.id },
          select: { id: true },
        });
        if (!existing) {
          return {
            error: "Zona de entrega no encontrada en esta sucursal" as const,
          };
        }
        saved = await tx.deliveryZone.update({
          where: { id: existing.id },
          data,
        });
      } else {
        saved = await tx.deliveryZone.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            ...data,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: parsed.data.id
            ? "delivery_zone.updated"
            : "delivery_zone.created",
          entityType: "DeliveryZone",
          entityId: saved.id,
          metadata: {
            name: saved.name,
            postalCodeCount: saved.postalCodes.length,
            feeCents: saved.feeCents,
          },
        },
      });

      return {
        zone: {
          id: saved.id,
          name: saved.name,
          postalCodes: saved.postalCodes,
          feeCents: saved.feeCents,
          freeDeliveryOverCents: saved.freeDeliveryOverCents,
          minOrderCents: saved.minOrderCents,
          estimatedMinutes: saved.estimatedMinutes,
          isActive: saved.isActive,
        },
      };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }
    revalidatePath("/app/configuracion");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos guardar la zona de entrega" };
  }
}

export async function deleteDeliveryZoneAction(
  rawInput: DeliveryZoneDeleteInput,
): Promise<StorefrontActionResult<{ deletedId: string }>> {
  const parsed = deliveryZoneDeleteSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Zona inválida" };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para eliminar zonas de entrega",
      };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.deliveryZone.findFirst({
        where: { id: parsed.data.zoneId, locationId: ctx.location.id },
        select: { id: true, name: true },
      });
      if (!existing) {
        return { error: "Zona de entrega no encontrada" as const };
      }

      await tx.deliveryZone.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "delivery_zone.deleted",
          entityType: "DeliveryZone",
          entityId: existing.id,
          metadata: { name: existing.name },
        },
      });
      return { deletedId: existing.id };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }
    revalidatePath("/app/configuracion");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos eliminar la zona de entrega" };
  }
}
