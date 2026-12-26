"use server";

import { revalidatePath } from "next/cache";
import { createId, PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import { splitBillByItems, splitBillCustom, splitBillEqual } from "@dolphin/domain";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import { splitBillSchema, type SplitBillInput } from "@/schemas/pos";
import {
  allocateDailyOrderMeta,
  assertEffectivePosPermission,
  resolveTerminalAndSession,
  writePosAuditLog,
} from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import { recalculateOrderTotals } from "./pos-pricing-engine";

export async function splitBillAction(
  rawInput: SplitBillInput,
): Promise<
  PosActionResult<{
    mode: "EQUAL" | "BY_ITEMS" | "CUSTOM";
    sharesCents?: number[];
    childOrderId?: string;
    amountCents?: number;
    parentOrder: PosOrderDetailDto;
  }>
> {
  const parsed = splitBillSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "División de cuenta inválida" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para dividir la cuenta" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: {
          courses: { orderBy: { index: "asc" } },
          lines: { where: { qty: { gt: 0 } }, orderBy: { createdAt: "asc" } },
          payments: { where: { status: "DONE", isChange: false } },
        },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const alreadyPaidBill = order.payments.reduce(
        (acc, p) => acc + (p.amountCents - p.tipCents),
        0,
      );
      const pendingBillCents = Math.max(0, order.totalCents - order.tipCents - alreadyPaidBill);

      if (parsed.data.mode === "EQUAL") {
        const shares = splitBillEqual(pendingBillCents, parsed.data.parts);
        const dto = await loadOrderDetailDto(tx, ctx, order.id);
        if (!dto) return { error: "No pudimos cargar el pedido" as const };
        return { mode: "EQUAL" as const, sharesCents: shares, parentOrder: dto };
      }

      if (parsed.data.mode === "CUSTOM") {
        const customRes = splitBillCustom(pendingBillCents, parsed.data.allocations);
        if (!customRes.isValid) {
          return { error: customRes.error ?? "Los montos personalizados no cuadran" as const };
        }
        const dto = await loadOrderDetailDto(tx, ctx, order.id);
        if (!dto) return { error: "No pudimos cargar el pedido" as const };
        return {
          mode: "CUSTOM" as const,
          sharesCents: customRes.allocations.map((a) => a.amountCents),
          parentOrder: dto,
        };
      }

      if (order.payments.length > 0) {
        return {
          error: "La cuenta ya tiene pagos parciales; usa división equitativa o personalizada" as const,
        };
      }

      const selectedSet = new Set(parsed.data.selectedLineIds);
      const expandedSelectedIds = [...parsed.data.selectedLineIds];
      for (const line of order.lines) {
        if (
          line.comboParentLineId &&
          selectedSet.has(line.comboParentLineId) &&
          !selectedSet.has(line.id)
        ) {
          expandedSelectedIds.push(line.id);
          selectedSet.add(line.id);
        }
      }

      let splitCheck;
      try {
        splitCheck = splitBillByItems(
          order.lines.map((l) => ({
            id: l.id,
            totalPriceCents: l.subtotalInclCents,
            name: l.productNameSnapshot,
            comboParentLineId: l.comboParentLineId,
          })),
          expandedSelectedIds,
        );
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Selección de artículos inválida" };
      }

      const remainingLines = order.lines.filter((l) => !selectedSet.has(l.id));
      if (remainingLines.length === 0) {
        return {
          error: "Deja al menos un platillo en la cuenta principal al dividir por artículos" as const,
        };
      }

      const { activeSession } = await resolveTerminalAndSession(tx, ctx);
      const folioMeta = await allocateDailyOrderMeta(
        tx,
        ctx,
        activeSession?.openedAt ?? null,
      );

      const childOrder = await tx.posOrder.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          uuid: createId(),
          sessionId: order.sessionId ?? activeSession?.id ?? null,
          terminalConfigId: order.terminalConfigId,
          orderNumber: folioMeta.orderNumber,
          dailyFolio: folioMeta.dailyFolio,
          ticketCode: folioMeta.ticketCode,
          state: "DRAFT",
          serviceType: order.serviceType,
          source: order.source,
          tableId: null,
          guestCount: 1,
          operatorEmployeeId: ctx.operator?.employeeId ?? order.operatorEmployeeId,
          createdByUserId: ctx.actorUserId,
          customerName: order.customerName,
          pricelistId: order.pricelistId,
          fiscalPositionId: order.fiscalPositionId,
          splitParentOrderId: order.id,
          kdsStatus: order.kdsStatus,
          kitchenOnPaper: order.kitchenOnPaper,
        },
      });

      const childCourseByParentCourseId = new Map<string, string>();
      for (const crs of order.courses) {
        const cloned = await tx.orderCourse.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            orderId: childOrder.id,
            uuid: createId(),
            name: crs.name,
            index: crs.index,
            fired: crs.fired,
            firedAt: crs.firedAt,
          },
        });
        childCourseByParentCourseId.set(crs.id, cloned.id);
      }

      for (const line of order.lines) {
        if (!selectedSet.has(line.id)) continue;
        await tx.posOrderLine.update({
          where: { id: line.id },
          data: {
            orderId: childOrder.id,
            orderCourseId: line.orderCourseId
              ? (childCourseByParentCourseId.get(line.orderCourseId) ?? null)
              : null,
          },
        });
      }

      await recalculateOrderTotals(tx, ctx, order.id);
      await recalculateOrderTotals(tx, ctx, childOrder.id);

      await writePosAuditLog(tx, ctx, {
        action: "order.split_by_items",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: {
          childOrderId: childOrder.id,
          selectedLineCount: expandedSelectedIds.length,
          amountCents: splitCheck.amountCents,
        },
      });

      const parentDto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!parentDto) return { error: "No pudimos recargar el pedido" as const };
      return {
        mode: "BY_ITEMS" as const,
        childOrderId: childOrder.id,
        amountCents: splitCheck.amountCents,
        parentOrder: parentDto,
      };
    });

    if (!res.parentOrder) return { ok: false, error: res.error ?? "No pudimos dividir la cuenta" };

    revalidatePath("/app/mesas");
    revalidatePath("/app/pedidos");
    revalidatePath("/pos");
    if (res.parentOrder.tableId) revalidatePath(`/app/mesas/${res.parentOrder.tableId}`);
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos dividir la cuenta" };
  }
}
