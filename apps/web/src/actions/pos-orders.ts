"use server";

import { revalidatePath } from "next/cache";
import { createId, PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { lockOrder, lockTable } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  openOrCreateOrderSchema,
  updateOrderContextSchema,
  type OpenOrCreateOrderInput,
  type UpdateOrderContextInput,
} from "@/schemas/pos";
import {
  allocateDailyOrderMeta,
  assertEffectivePosPermission,
  resolveTerminalAndSession,
  writePosAuditLog,
} from "./pos-engine";
import { emitKdsRealtime } from "./kds-helpers";
import { loadOrderDetailDto } from "./pos-order-serializer";
import {
  recalculateOrderTotals,
  resolveItemUnitPriceCents,
  resolveOrderTaxContext,
  resolvePricelistContext,
} from "./pos-pricing-engine";

function revalidateOrderPaths(tableId?: string | null): void {
  revalidatePath("/app/mesas");
  revalidatePath("/app/pedidos");
  revalidatePath("/pos");
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

export async function openOrCreateOrderAction(
  rawInput: OpenOrCreateOrderInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = openOrCreateOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos del pedido inválidos" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para tomar pedidos" };
    }
    throw err;
  }

  const usesTables = !ctx.organization.hiddenFeatures.includes("tables");
  if (parsed.data.serviceType === "DINE_IN" && !parsed.data.tableId && usesTables) {
    return { ok: false, error: "Selecciona una mesa para comer aquí" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      let resolvedTableId: string | null = null;
      if (parsed.data.serviceType === "DINE_IN" && parsed.data.tableId) {
        const mainTableId = await lockTable(tx, parsed.data.tableId);
        const table = await tx.restaurantTable.findFirst({
          where: { id: parsed.data.tableId, locationId: ctx.location.id, isActive: true },
          select: { id: true },
        });
        if (!table) return { error: "Mesa no encontrada en esta sucursal" as const };
        resolvedTableId = mainTableId;

        const existing = await tx.posOrder.findFirst({
          where: {
            locationId: ctx.location.id,
            tableId: resolvedTableId,
            state: "DRAFT",
            splitParentOrderId: null,
          },
          select: { id: true },
        });
        if (existing) {
          const dto = await loadOrderDetailDto(tx, ctx, existing.id);
          if (dto) return { order: dto };
        }
      }

      const { terminal, activeSession } = await resolveTerminalAndSession(tx, ctx);
      const { fiscalPositionId } = await resolveOrderTaxContext(
        tx,
        ctx,
        null,
        terminal?.defaultFiscalPositionId,
      );
      const folioMeta = await allocateDailyOrderMeta(
        tx,
        ctx,
        activeSession?.openedAt ?? null,
      );

      const created = await tx.posOrder.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          uuid: parsed.data.clientUuid ?? createId(),
          sessionId: activeSession?.id ?? null,
          terminalConfigId: terminal?.id ?? null,
          orderNumber: folioMeta.orderNumber,
          dailyFolio: folioMeta.dailyFolio,
          ticketCode: folioMeta.ticketCode,
          state: "DRAFT",
          serviceType: parsed.data.serviceType,
          source: ctx.operator?.posRole === "SUPERVISED" ? "WAITER" : "POS",
          tableId: resolvedTableId,
          guestCount: parsed.data.guestCount,
          operatorEmployeeId: ctx.operator?.employeeId ?? null,
          createdByUserId: ctx.actorUserId,
          customerName: parsed.data.customerName ?? null,
          customerPhone: parsed.data.customerPhone ?? null,
          pricelistId: parsed.data.pricelistId ?? terminal?.defaultPricelistId ?? null,
          fiscalPositionId,
        },
      });

      const templates = await tx.courseTemplate.findMany({
        where: { OR: [{ locationId: null }, { locationId: ctx.location.id }] },
        orderBy: { sequence: "asc" },
      });
      const defaultCourses =
        templates.length > 0
          ? templates.map((t, idx) => ({ name: t.name, index: idx + 1 }))
          : [
              { name: "Entradas", index: 1 },
              { name: "Platos Fuertes", index: 2 },
              { name: "Postres", index: 3 },
            ];

      for (const crs of defaultCourses) {
        await tx.orderCourse.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            orderId: created.id,
            uuid: createId(),
            name: crs.name,
            index: crs.index,
            fired: false,
          },
        });
      }

      await writePosAuditLog(tx, ctx, {
        action: "order.opened",
        entityType: "PosOrder",
        entityId: created.id,
        metadata: {
          orderNumber: created.orderNumber,
          serviceType: created.serviceType,
          tableId: resolvedTableId,
        },
      });

      const dto = await loadOrderDetailDto(tx, ctx, created.id);
      if (!dto) return { error: "No pudimos cargar el pedido recién creado" as const };
      return { order: dto };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidateOrderPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos abrir el pedido" };
  }
}

export async function updateOrderContextAction(
  rawInput: UpdateOrderContextInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = updateOrderContextSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para modificar pedidos" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      if (parsed.data.tableId) await lockTable(tx, parsed.data.tableId);
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: {
          lines: {
            include: {
              menuItem: { select: { categoryId: true, itemType: true, basePriceCents: true } },
              variant: { select: { priceCents: true } },
            },
          },
        },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const nextServiceType = parsed.data.serviceType ?? order.serviceType;
      let nextTableId = parsed.data.tableId !== undefined ? parsed.data.tableId : order.tableId;
      if (nextServiceType !== "DINE_IN") {
        nextTableId = null;
      } else if (nextTableId) {
        const tbl = await tx.restaurantTable.findFirst({
          where: { id: nextTableId, locationId: ctx.location.id, isActive: true },
          select: { id: true, parentTableId: true, name: true },
        });
        if (!tbl) return { error: "Mesa no encontrada" as const };
        if (tbl.parentTableId !== null) {
          return { error: "Elige la mesa principal para asignar este pedido" as const };
        }
        const conflict = await tx.posOrder.findFirst({
          where: {
            locationId: ctx.location.id,
            tableId: tbl.id,
            state: "DRAFT",
            splitParentOrderId: null,
            id: { not: order.id },
          },
          select: { id: true },
        });
        if (conflict) {
          return { error: `La mesa ${tbl.name} ya tiene una cuenta abierta` as const };
        }
      } else if (!ctx.organization.hiddenFeatures.includes("tables")) {
        return { error: "Selecciona una mesa para comer aquí" as const };
      }

      const nextPricelistId =
        parsed.data.pricelistId !== undefined ? parsed.data.pricelistId : order.pricelistId;
      const pricelistChanged =
        parsed.data.pricelistId !== undefined && nextPricelistId !== order.pricelistId;

      await tx.posOrder.update({
        where: { id: order.id },
        data: {
          serviceType: nextServiceType,
          tableId: nextTableId,
          ...(parsed.data.guestCount !== undefined ? { guestCount: parsed.data.guestCount } : {}),
          ...(parsed.data.pricelistId !== undefined ? { pricelistId: nextPricelistId } : {}),
          ...(parsed.data.customerName !== undefined ? { customerName: parsed.data.customerName } : {}),
          ...(parsed.data.customerPhone !== undefined ? { customerPhone: parsed.data.customerPhone } : {}),
          ...(parsed.data.kitchenNote !== undefined ? { kitchenNote: parsed.data.kitchenNote } : {}),
          ...(parsed.data.hasAllergy !== undefined
            ? {
                hasAllergy: parsed.data.hasAllergy,
                allergyAckAt: null,
                allergyAckByEmployeeId: null,
              }
            : {}),
        },
      });

      if (parsed.data.hasAllergy !== undefined) {
        await writePosAuditLog(tx, ctx, {
          action: parsed.data.hasAllergy ? "pos.allergy_declared" : "pos.allergy_removed",
          entityType: "PosOrder",
          entityId: order.id,
          metadata: { kitchenNote: parsed.data.kitchenNote ?? order.kitchenNote },
        });
        await emitKdsRealtime(tx, ctx, ["kds"], "kds.allergy_updated", order.id, {
          orderId: order.id,
        });
      }

      if (pricelistChanged) {
        const plCtx = await resolvePricelistContext(tx, ctx, nextPricelistId);
        for (const line of order.lines) {
          if (line.comboParentLineId || line.menuItem.itemType === "COMBO") continue;
          const base = line.variant?.priceCents ?? line.menuItem.basePriceCents;
          const nextUnit = resolveItemUnitPriceCents({
            ...plCtx,
            menuItemId: line.menuItemId,
            variantId: line.variantId,
            categoryId: line.menuItem.categoryId,
            basePriceCents: base,
            qty: Number(line.qty),
          });
          await tx.posOrderLine.update({
            where: { id: line.id },
            data: { unitPriceCents: nextUnit },
          });
        }
        await recalculateOrderTotals(tx, ctx, order.id);
      }

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido" as const };
      return { order: dto, prevTableId: order.tableId };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidateOrderPaths(res.prevTableId);
    revalidateOrderPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos actualizar el pedido" };
  }
}
