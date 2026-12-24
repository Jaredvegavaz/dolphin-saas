"use server";

import { revalidatePath } from "next/cache";
import { kitchenAllergyAlerts } from "@/lib/allergy-note";
import { createId, PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import type { KitchenTicketItem } from "@dolphin/printing";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { requireTenantContext } from "@/lib/session";
import {
  computeKitchenLineDeltas,
  createOrderCourseSchema,
  fireCourseSchema,
  type CreateOrderCourseInput,
  type FireCourseInput,
} from "@/schemas/pos";
import { assertEffectivePosPermission, writePosAuditLog } from "./pos-engine";
import {
  formatModifiersText,
  loadOrderDetailDto,
  parseModifiersJson,
} from "./pos-order-serializer";
import { enqueueKitchenDeltaPrintJob } from "./pos-printing-helpers";

function revalidateCoursePaths(tableId?: string | null): void {
  revalidatePath("/app/mesas");
  revalidatePath("/app/pedidos");
  revalidatePath("/pos");
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

export async function createOrderCourseAction(
  rawInput: CreateOrderCourseInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = createOrderCourseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Nombre de tiempo inválido" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para crear tiempos" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: { courses: { orderBy: { index: "desc" }, take: 1 } },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const nextIndex = (order.courses[0]?.index ?? 0) + 1;
      await tx.orderCourse.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          orderId: order.id,
          uuid: createId(),
          name: parsed.data.name,
          index: nextIndex,
          fired: false,
        },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido" as const };
      return { order: dto };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateCoursePaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos agregar el tiempo" };
  }
}

export async function fireCourseAction(
  rawInput: FireCourseInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = fireCourseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Tiempo inválido" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para marchar tiempos" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: {
          table: { select: { name: true } },
          prepOrders: { select: { id: true } },
          courses: true,
          lines: {
            where: { orderCourseId: parsed.data.courseId },
            include: { prepLines: { select: { deltaQty: true } } },
          },
        },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const course = order.courses.find((c) => c.id === parsed.data.courseId);
      if (!course) return { error: "Tiempo no encontrado en este pedido" as const };

      await tx.orderCourse.update({
        where: { id: course.id },
        data: { fired: true, firedAt: new Date() },
      });

      const sentMap = new Map<string, number>();
      const modTextByLine = new Map<string, string | null>();
      for (const l of order.lines) {
        sentMap.set(
          l.id,
          l.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0),
        );
        modTextByLine.set(l.id, formatModifiersText(parseModifiersJson(l.modifiersSnapshotJson)));
      }

      const deltaRes = computeKitchenLineDeltas(
        order.lines
          .filter((l) => !l.comboParentLineId)
          .map((l) => ({
            id: l.id,
            productNameSnapshot: l.productNameSnapshot,
            qty: Number(l.qty),
            modifiersText: modTextByLine.get(l.id) ?? null,
            kitchenNote: l.kitchenNote,
          })),
        sentMap,
      );

      const prepPrinter = await tx.kitchenPrinter.findFirst({
        where: { locationId: ctx.location.id, useType: "PREPARATION", isActive: true },
        orderBy: { createdAt: "asc" },
      });

      const roundNumber = order.prepOrders.length + 1;
      const allergyAlerts = kitchenAllergyAlerts(
        order,
        order.lines.flatMap((l) => [l.kitchenNote, l.customerNote]),
      );

      if (deltaRes.hasDeltas) {
        const prepOrder = await tx.prepOrder.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            orderId: order.id,
            uuid: createId(),
            stationName: prepPrinter?.name ?? "Cocina",
            sentByEmployeeId: ctx.operator?.employeeId ?? null,
          },
        });

        for (const d of deltaRes.deltas) {
          await tx.prepLine.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              prepOrderId: prepOrder.id,
              orderLineId: d.orderLineId,
              uuid: createId(),
              productNameSnapshot: d.productNameSnapshot,
              deltaQty: d.deltaQty,
              modifiersText: d.modifiersText,
              note: d.note,
              isCancellation: d.isCancellation,
            },
          });
        }

        const ticketItems: KitchenTicketItem[] = deltaRes.deltas.map((d) => ({
          quantity: Math.abs(d.deltaQty),
          name: d.productNameSnapshot,
          action: d.isCancellation ? "CANCEL" : "ADD",
          selectedModifiers: d.modifiersText
            ? d.modifiersText.split(", ").map((name) => ({ name }))
            : undefined,
          notes: d.note,
        }));

        await enqueueKitchenDeltaPrintJob(tx, ctx, {
          orderId: order.id,
          dailyFolio: order.dailyFolio,
          serviceType: order.serviceType,
          tableName: order.table?.name ?? null,
          courseName: course.name,
          roundNumber,
          allergyAlerts,
          orderKitchenNote: order.kitchenNote,
          stationName: prepPrinter?.name ?? "Cocina",
          printerId: prepPrinter?.id ?? null,
          paperSize: prepPrinter?.paperSize,
          ticketKind: "PREP",
          items: ticketItems,
        });
      } else if (order.lines.some((l) => Number(l.qty) > 0)) {
        const recallItems: KitchenTicketItem[] = order.lines
          .filter((l) => Number(l.qty) > 0 && !l.comboParentLineId)
          .map((l) => ({
            quantity: Number(l.qty),
            name: l.productNameSnapshot,
            action: "ADD",
            notes: l.kitchenNote,
          }));

        await enqueueKitchenDeltaPrintJob(tx, ctx, {
          orderId: order.id,
          dailyFolio: order.dailyFolio,
          serviceType: order.serviceType,
          tableName: order.table?.name ?? null,
          courseName: `MARCHAR: ${course.name}`,
          roundNumber,
          allergyAlerts,
          orderKitchenNote: order.kitchenNote,
          stationName: prepPrinter?.name ?? "Cocina",
          printerId: prepPrinter?.id ?? null,
          paperSize: prepPrinter?.paperSize,
          ticketKind: "RECALL",
          items: recallItems,
        });
      }

      await tx.posOrderLine.updateMany({
        where: {
          orderId: order.id,
          orderCourseId: course.id,
          kdsItemStatus: "PENDING",
          qty: { gt: 0 },
        },
        data: { kdsItemStatus: "IN_PREP" },
      });

      if (order.kdsStatus === "PENDING") {
        await tx.posOrder.update({
          where: { id: order.id },
          data: { kdsStatus: "IN_PREP" },
        });
      }

      await writePosAuditLog(tx, ctx, {
        action: "order.course_fired",
        entityType: "OrderCourse",
        entityId: course.id,
        metadata: { orderId: order.id, courseName: course.name },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido" as const };
      return { order: dto };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };
    revalidateCoursePaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos marchar el tiempo" };
  }
}
