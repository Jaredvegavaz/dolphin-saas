"use server";

import { revalidatePath } from "next/cache";
import { kitchenAllergyAlerts } from "@/lib/allergy-note";
import { createId, withTenantTransaction } from "@dolphin/db";
import type { PosOrderDetailDto } from "@/components/pos/types";
import type { WaiterActionResult } from "@/components/meseros/types";
import { requireTenantContext } from "@/lib/session";
import {
  evaluateWaiterPermission,
  fireWaiterCourseSchema,
  openWaiterTableSchema,
  resolveServerOrderSource,
  type FireWaiterCourseInput,
  type OpenWaiterTableInput,
} from "@/schemas/waiter";
import {
  allocateDailyOrderMeta,
  hasEffectivePosPermission,
  resolveTerminalAndSession,
  writePosAuditLog,
} from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { resolveOrderTaxContext } from "./pos-pricing-engine";
import { enqueueKitchenDeltaPrintJob } from "./pos-printing-helpers";

function revalidateWaiterPaths(tableId?: string | null): void {
  revalidatePath("/meseros");
  revalidatePath("/cocina");
  revalidatePath("/app/mesas");
  revalidatePath("/app/pedidos");
  revalidatePath("/pos");
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

export async function openWaiterTableAction(
  rawInput: OpenWaiterTableInput,
): Promise<WaiterActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = openWaiterTableSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de mesa inválidos" };
  }

  const ctx = await requireTenantContext();
  const guard = evaluateWaiterPermission(
    {
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    "OPEN_TABLE",
  );
  if (!guard.allowed) {
    return { ok: false, error: guard.reason ?? "Sin permisos para abrir mesas" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      if (parsed.data.clientUuid) {
        const idempotent = await tx.posOrder.findFirst({
          where: { uuid: parsed.data.clientUuid, locationId: ctx.location.id },
          select: { id: true },
        });
        if (idempotent) {
          const dto = await loadOrderDetailDto(tx, ctx, idempotent.id);
          if (dto) return { order: dto };
        }
      }

      const table = await tx.restaurantTable.findFirst({
        where: { id: parsed.data.tableId, locationId: ctx.location.id, isActive: true },
        select: { id: true, name: true, parentTableId: true },
      });
      if (!table) return { error: "Mesa no encontrada en esta sucursal" as const };
      const rootTableId = table.parentTableId ?? table.id;

      const existing = await tx.posOrder.findFirst({
        where: {
          locationId: ctx.location.id,
          tableId: rootTableId,
          state: "DRAFT",
          splitParentOrderId: null,
        },
        select: { id: true },
      });
      if (existing) {
        const dto = await loadOrderDetailDto(tx, ctx, existing.id);
        if (dto) return { order: dto };
      }

      const { terminal, activeSession } = await resolveTerminalAndSession(tx, ctx);
      const { fiscalPositionId } = await resolveOrderTaxContext(
        tx,
        ctx,
        null,
        terminal?.defaultFiscalPositionId,
      );
      const folioMeta = await allocateDailyOrderMeta(tx, ctx, activeSession?.openedAt ?? null);
      const serverSource = resolveServerOrderSource(
        ctx.operator?.posRole ?? null,
        ctx.memberRole,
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
          serviceType: "DINE_IN",
          source: serverSource,
          tableId: rootTableId,
          guestCount: parsed.data.guestCount,
          operatorEmployeeId: ctx.operator?.employeeId ?? null,
          createdByUserId: ctx.actorUserId,
          pricelistId: terminal?.defaultPricelistId ?? null,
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

      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "floor",
          eventType: "TABLE_OPENED",
          entityId: created.id,
          payloadJson: {
            orderId: created.id,
            tableId: rootTableId,
            tableName: table.name,
            guestCount: parsed.data.guestCount,
          },
        },
      });

      await writePosAuditLog(tx, ctx, {
        action: "waiter.table_opened",
        entityType: "PosOrder",
        entityId: created.id,
        metadata: { tableId: rootTableId, guestCount: parsed.data.guestCount, source: serverSource },
      });

      const dto = await loadOrderDetailDto(tx, ctx, created.id);
      if (!dto) return { error: "No pudimos cargar la cuenta recién abierta" as const };
      return { order: dto };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidateWaiterPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos abrir la mesa" };
  }
}

export async function fireWaiterCourseAction(
  rawInput: FireWaiterCourseInput,
): Promise<WaiterActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = fireWaiterCourseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Tiempo inválido" };
  }

  const ctx = await requireTenantContext();
  const guard = evaluateWaiterPermission(
    {
      canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    "FIRE_COURSE",
  );
  if (!guard.allowed) {
    return { ok: false, error: guard.reason ?? "Sin permisos para marchar tiempos" };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: {
          table: { select: { name: true } },
          courses: true,
          prepOrders: { select: { id: true } },
          lines: { where: { orderCourseId: parsed.data.courseId, comboParentLineId: null } },
        },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const course = order.courses.find((c) => c.id === parsed.data.courseId);
      if (!course) return { error: "Tiempo no encontrado en este pedido" as const };

      await tx.orderCourse.update({
        where: { id: course.id },
        data: { fired: true, firedAt: new Date() },
      });

      const activeLines = order.lines.filter((l) => Number(l.qty) > 0);
      if (activeLines.length > 0) {
        const prepPrinter = await tx.kitchenPrinter.findFirst({
          where: { locationId: ctx.location.id, useType: "PREPARATION", isActive: true },
          orderBy: { createdAt: "asc" },
        });
        await enqueueKitchenDeltaPrintJob(tx, ctx, {
          orderId: order.id,
          dailyFolio: order.dailyFolio,
          serviceType: order.serviceType,
          tableName: order.table?.name ?? null,
          courseName: `MARCHAR: ${course.name}`,
          roundNumber: order.prepOrders.length + 1,
          allergyAlerts: kitchenAllergyAlerts(order),
          orderKitchenNote: order.kitchenNote,
          stationName: prepPrinter?.name ?? "Cocina",
          printerId: prepPrinter?.id ?? null,
          paperSize: prepPrinter?.paperSize,
          ticketKind: "RECALL",
          items: activeLines.map((l) => ({
            quantity: Number(l.qty),
            name: l.productNameSnapshot,
            action: "ADD",
            notes: l.kitchenNote,
          })),
        });
      }

      await tx.posOrderLine.updateMany({
        where: { orderId: order.id, orderCourseId: course.id, kdsItemStatus: "PENDING", qty: { gt: 0 } },
        data: { kdsItemStatus: "IN_PREP" },
      });

      await tx.realtimeEvent.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          channel: "kds",
          eventType: "COURSE_FIRED",
          entityId: order.id,
          payloadJson: { orderId: order.id, courseId: course.id, courseName: course.name },
        },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido" as const };
      return { order: dto };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateWaiterPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos marchar el tiempo" };
  }
}
