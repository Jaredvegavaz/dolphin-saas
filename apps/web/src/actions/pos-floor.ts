"use server";

import { revalidatePath } from "next/cache";
import {
  createId,
  PermissionDeniedError,
  Prisma,
  withTenantTransaction,
  type TenantTxClient,
} from "@dolphin/db";
import type { PosActionResult } from "@/components/pos/types";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import {
  createFloorSchema,
  createTableSchema,
  updateTableLayoutSchema,
  type CreateFloorInput,
  type CreateTableInput,
  type UpdateTableLayoutInput,
} from "@/schemas/pos";
import { assertEffectivePosPermission, writePosAuditLog } from "./pos-engine";

function revalidateFloorPaths(): void {
  revalidatePath("/app/mesas");
  revalidatePath("/pos");
  revalidatePath("/app/pedidos");
}

export async function createFloorAction(
  rawInput: CreateFloorInput,
): Promise<PosActionResult<{ floorId: string }>> {
  const parsed = createFloorSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de salón inválidos" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para administrar salones y mesas" };
    }
    throw err;
  }

  try {
    const floor = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const created = await tx.restaurantFloor.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          name: parsed.data.name,
          sequence: parsed.data.sequence,
          layoutConfig: { width: parsed.data.width, height: parsed.data.height },
          isActive: true,
        },
        select: { id: true },
      });

      await writePosAuditLog(tx, ctx, {
        action: "floor.created",
        entityType: "RestaurantFloor",
        entityId: created.id,
        metadata: { name: parsed.data.name },
      });
      return created;
    });

    revalidateFloorPaths();
    return { ok: true, data: { floorId: floor.id } };
  } catch {
    return { ok: false, error: "No pudimos crear el salón" };
  }
}

/** Most restaurants have one room, so nobody is asked to create it before the first table. */
async function createFirstFloor(tx: TenantTxClient, ctx: TenantSessionContext) {
  return tx.restaurantFloor.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      name: "Salón",
      sequence: 10,
      layoutConfig: { width: 960, height: 640 },
      isActive: true,
    },
    select: { id: true },
  });
}

export async function createTableAction(
  rawInput: CreateTableInput,
): Promise<PosActionResult<{ tableId: string }>> {
  const parsed = createTableSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de mesa inválidos" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para crear mesas" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const { floorId } = parsed.data;
      const existing = await tx.restaurantFloor.findFirst({
        where: {
          locationId: ctx.location.id,
          isActive: true,
          ...(floorId === null ? {} : { id: floorId }),
        },
        orderBy: { sequence: "asc" },
        select: { id: true },
      });
      const floor = existing ?? (floorId === null ? await createFirstFloor(tx, ctx) : null);
      if (!floor) {
        return { error: "El salón seleccionado no pertenece a esta sucursal" as const };
      }

      const id = createId();
      const qrIdentifier = `${ctx.location.slug}-m${parsed.data.tableNumber}-${id.slice(-5)}`;
      const created = await tx.restaurantTable.create({
        data: {
          id,
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          floorId: floor.id,
          name: parsed.data.name,
          tableNumber: parsed.data.tableNumber,
          seats: parsed.data.seats,
          qrIdentifier,
          posX: parsed.data.posX,
          posY: parsed.data.posY,
          width: parsed.data.width,
          height: parsed.data.height,
          shape: parsed.data.shape,
          isActive: true,
        },
        select: { id: true },
      });

      await writePosAuditLog(tx, ctx, {
        action: "table.created",
        entityType: "RestaurantTable",
        entityId: created.id,
        metadata: {
          floorId: floor.id,
          name: parsed.data.name,
          tableNumber: parsed.data.tableNumber,
        },
      });
      return { tableId: created.id };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidateFloorPaths();
    return { ok: true, data: { tableId: res.tableId } };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: "Ya existe una mesa con ese número en este salón" };
    }
    return { ok: false, error: "No pudimos crear la mesa" };
  }
}

export async function updateTableLayoutAction(
  rawInput: UpdateTableLayoutInput,
): Promise<PosActionResult<{ tableId: string }>> {
  const parsed = updateTableLayoutSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Posición inválida" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para editar el plano de mesas" };
    }
    throw err;
  }

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.restaurantTable.findFirst({
        where: { id: parsed.data.tableId, locationId: ctx.location.id, isActive: true },
        select: { id: true },
      });
      if (!existing) return null;

      await tx.restaurantTable.update({
        where: { id: existing.id },
        data: {
          posX: parsed.data.posX,
          posY: parsed.data.posY,
          ...(parsed.data.seats !== undefined ? { seats: parsed.data.seats } : {}),
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        },
      });
      return existing.id;
    });

    if (!updated) return { ok: false, error: "Mesa no encontrada en esta sucursal" };

    revalidateFloorPaths();
    return { ok: true, data: { tableId: updated } };
  } catch {
    return { ok: false, error: "No pudimos guardar la posición de la mesa" };
  }
}
