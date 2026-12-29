"use server";

import { revalidatePath } from "next/cache";
import { createId, withTenantTransaction, type TenantTxClient } from "@dolphin/db";
import { isKitchenLineDone, selectKitchenLines } from "@/lib/kitchen-lines";
import { loadKitchenRouting, resolveKitchenStationId } from "@/lib/kitchen-routing";
import type { TenantSessionContext } from "@/lib/session";
import {
  setKitchenScreensSchema,
  upsertKitchenStationSchema,
  type SetKitchenScreensInput,
  type UpsertKitchenStationInput,
} from "@/schemas/kitchens";
import {
  authorizeCatalogAction,
  isPrismaUniqueError,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";
import { kdsActiveOrderWhere } from "./kds-queries";
import { assignKitchenStation } from "./kitchen-routes";

function revalidateKitchenPaths(): void {
  for (const path of ["/app/cocinas", "/app/menu", "/app/impresoras", "/cocina"]) {
    revalidatePath(path);
  }
}

/** Orders with dishes this kitchen has not finished. */
async function countPendingOrders(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  stationId: string,
): Promise<number> {
  const routing = await loadKitchenRouting(tx, ctx.location.id);
  const orders = await tx.posOrder.findMany({
    where: { ...kdsActiveOrderWhere(ctx.location.id), kdsStatus: { in: ["PENDING", "IN_PREP"] } },
    select: {
      lines: {
        where: { qty: { gt: 0 }, kdsItemStatus: { not: "CANCELLED" } },
        select: {
          id: true,
          comboParentLineId: true,
          menuItemId: true,
          qty: true,
          completedQty: true,
          kdsItemStatus: true,
          menuItem: { select: { categoryId: true } },
        },
      },
    },
  });
  return orders.filter((order) =>
    selectKitchenLines(order.lines).some(
      (line) =>
        !isKitchenLineDone({
          qty: Number(line.qty),
          completedQty: Number(line.completedQty),
          kdsItemStatus: line.kdsItemStatus,
        }) &&
        resolveKitchenStationId(routing, {
          menuItemId: line.menuItemId,
          categoryId: line.menuItem.categoryId,
        }) === stationId,
    ),
  ).length;
}

export async function upsertKitchenStationAction(
  rawInput: UpsertKitchenStationInput,
): Promise<CatalogActionResult<{ stationId: string }>> {
  const parsed = upsertKitchenStationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos de la cocina" };
  }
  const auth = await authorizeCatalogAction("manage", "No tienes permisos para editar las cocinas");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const { id, name, printerId, workMode, usesScreen, isActive } = parsed.data;
  const categoryIds = [...new Set(parsed.data.categoryIds)];
  const locationId = ctx.location.id;

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const current = id
        ? await tx.kitchenStation.findFirst({
            where: { id, locationId },
            select: { id: true, isActive: true, usesScreen: true },
          })
        : null;
      if (id && !current) return { error: "Esa cocina ya no existe en esta sucursal" };

      const sameName = await tx.kitchenStation.findFirst({
        where: {
          locationId,
          name: { equals: name, mode: "insensitive" },
          ...(id ? { id: { not: id } } : {}),
        },
        select: { id: true },
      });
      if (sameName) return { error: `Ya tienes una cocina llamada "${name}"` };

      if (printerId) {
        const printer = await tx.kitchenPrinter.findFirst({
          where: { id: printerId, locationId, useType: "PREPARATION" },
          select: { id: true },
        });
        if (!printer) return { error: "Esa impresora ya no está disponible" };
      }
      if (categoryIds.length > 0) {
        const found = await tx.menuCategory.count({ where: { id: { in: categoryIds } } });
        if (found !== categoryIds.length) return { error: "Una de las categorías ya no existe" };
      }

      const losesScreen = current?.usesScreen && !usesScreen;
      if (current?.isActive && (!isActive || losesScreen)) {
        const pending = await countPendingOrders(tx, ctx, current.id);
        if (pending > 0) {
          return {
            error: `"${name}" tiene ${pending === 1 ? "1 pedido pendiente" : `${pending} pedidos pendientes`}. Termínalos antes de ${isActive ? "quitarle la pantalla" : "desactivarla"}.`,
          };
        }
      }

      const fields = { name, printerId, workMode, usesScreen, isActive };
      const station = current
        ? await tx.kitchenStation.update({
            where: { id: current.id },
            data: fields,
            select: { id: true },
          })
        : await tx.kitchenStation.create({
            data: { id: createId(), organizationId: ctx.organization.id, locationId, ...fields },
            select: { id: true },
          });

      await tx.kitchenStationRoute.deleteMany({
        where: { stationId: station.id, categoryId: { not: null, notIn: categoryIds } },
      });
      for (const categoryId of categoryIds) {
        await assignKitchenStation(tx, ctx, { categoryId }, station.id);
      }

      await writeCatalogAuditLog(tx, ctx, {
        action: current ? "kitchen_station.updated" : "kitchen_station.created",
        entityType: "KitchenStation",
        entityId: station.id,
        metadata: { ...fields, categoryIds },
      });
      return { stationId: station.id };
    });

    if ("error" in result && result.error) return { ok: false, error: result.error };
    revalidateKitchenPaths();
    return { ok: true, data: { stationId: result.stationId as string } };
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return { ok: false, error: "Alguien más acaba de cambiar las cocinas. Intenta de nuevo." };
    }
    return { ok: false, error: "No pudimos guardar la cocina" };
  }
}

/** One switch for the restaurants that work only with paper. */
export async function setKitchenScreensAction(
  rawInput: SetKitchenScreensInput,
): Promise<CatalogActionResult<{ usesScreens: boolean }>> {
  const parsed = setKitchenScreensSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida" };
  const auth = await authorizeCatalogAction("manage", "No tienes permisos para editar las cocinas");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const { usesScreens } = parsed.data;
  const locationId = ctx.location.id;

  try {
    const error = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const stations = await tx.kitchenStation.findMany({
        where: { locationId, isActive: true },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          usesScreen: true,
          printer: { select: { isActive: true } },
        },
      });
      if (!usesScreens) {
        const withoutPrinter = stations.filter((station) => !station.printer?.isActive);
        if (withoutPrinter.length > 0) {
          const names = withoutPrinter.map((station) => station.name).join(", ");
          return `Primero elige una impresora encendida para: ${names}.`;
        }
        for (const station of stations.filter((candidate) => candidate.usesScreen)) {
          const pending = await countPendingOrders(tx, ctx, station.id);
          if (pending > 0) {
            return `"${station.name}" tiene pedidos pendientes en su pantalla. Termínalos y vuelve a intentar.`;
          }
        }
      }
      await tx.kitchenStation.updateMany({
        where: { locationId, isActive: true },
        data: { usesScreen: usesScreens },
      });
      await writeCatalogAuditLog(tx, ctx, {
        action: "kitchen_station.screens_changed",
        entityType: "Location",
        entityId: locationId,
        metadata: { usesScreens },
      });
      return null;
    });
    if (error) return { ok: false, error };
    revalidateKitchenPaths();
    return { ok: true, data: { usesScreens } };
  } catch {
    return { ok: false, error: "No pudimos cambiar las cocinas" };
  }
}
