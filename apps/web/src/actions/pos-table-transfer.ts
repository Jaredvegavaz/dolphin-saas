"use server";

import { revalidatePath } from "next/cache";
import { PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import type { PosActionResult } from "@/components/pos/types";
import { lockTable } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  detectTableMergeCycle,
  mergeTablesSchema,
  unmergeTableSchema,
  type MergeTablesInput,
  type UnmergeTableInput,
} from "@/schemas/pos";
import { assertEffectivePosPermission, writePosAuditLog } from "./pos-engine";

function revalidateFloorPaths(): void {
  revalidatePath("/app/mesas");
  revalidatePath("/pos");
  revalidatePath("/app/pedidos");
}

export async function mergeTablesAction(
  rawInput: MergeTablesInput,
): Promise<PosActionResult<{ childTableId: string; parentTableId: string }>> {
  const parsed = mergeTablesSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Selección inválida" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para unir mesas" };
    }
    throw err;
  }

  const { childTableId, parentTableId } = parsed.data;

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockTable(tx, childTableId);
      await lockTable(tx, parentTableId);
      const tables = await tx.restaurantTable.findMany({
        where: { locationId: ctx.location.id, isActive: true },
        select: { id: true, name: true, parentTableId: true },
      });

      const parentMap = new Map(tables.map((t) => [t.id, t.parentTableId]));
      const child = tables.find((t) => t.id === childTableId);
      const parent = tables.find((t) => t.id === parentTableId);
      if (!child || !parent) {
        return { error: "Una o ambas mesas no existen en esta sucursal" as const };
      }
      if (parent.parentTableId !== null) {
        return { error: "La mesa principal ya está unida a otra mesa" as const };
      }
      if (detectTableMergeCycle(childTableId, parentTableId, parentMap)) {
        return { error: "Unir estas mesas crearía una referencia circular" as const };
      }
      if (tables.some((t) => t.parentTableId === childTableId)) {
        return { error: "Separa primero las mesas acopladas a la mesa secundaria" as const };
      }

      const childDraft = await tx.posOrder.findFirst({
        where: { locationId: ctx.location.id, tableId: childTableId, state: "DRAFT" },
        select: { id: true },
      });
      if (childDraft) {
        return {
          error: "La mesa secundaria tiene una cuenta abierta; muévela o cóbrala primero" as const,
        };
      }

      await tx.restaurantTable.update({
        where: { id: childTableId },
        data: { parentTableId },
      });

      await writePosAuditLog(tx, ctx, {
        action: "table.merged",
        entityType: "RestaurantTable",
        entityId: childTableId,
        metadata: { childTableId, parentTableId },
      });

      return { ok: true as const };
    });

    if ("error" in result && result.error) return { ok: false, error: result.error };

    revalidateFloorPaths();
    return { ok: true, data: { childTableId, parentTableId } };
  } catch {
    return { ok: false, error: "No pudimos unir las mesas" };
  }
}

export async function unmergeTableAction(
  rawInput: UnmergeTableInput,
): Promise<PosActionResult<{ tableId: string }>> {
  const parsed = unmergeTableSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Mesa inválida" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para separar mesas" };
    }
    throw err;
  }

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const table = await tx.restaurantTable.findFirst({
        where: { id: parsed.data.tableId, locationId: ctx.location.id, isActive: true },
        select: { id: true, parentTableId: true },
      });
      if (!table) return null;

      await tx.restaurantTable.update({
        where: { id: table.id },
        data: { parentTableId: null },
      });

      await writePosAuditLog(tx, ctx, {
        action: "table.unmerged",
        entityType: "RestaurantTable",
        entityId: table.id,
        metadata: { previousParentTableId: table.parentTableId },
      });

      return table.id;
    });

    if (!updated) return { ok: false, error: "Mesa no encontrada" };

    revalidateFloorPaths();
    return { ok: true, data: { tableId: updated } };
  } catch {
    return { ok: false, error: "No pudimos separar la mesa" };
  }
}
