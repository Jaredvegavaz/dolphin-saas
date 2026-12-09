"use server";

import { revalidatePath } from "next/cache";
import { createId, PermissionDeniedError, withTenantTransaction } from "@dolphin/db";
import type { KitchenTicketItem } from "@dolphin/printing";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { requireTenantContext } from "@/lib/session";
import {
  computeKitchenLineDeltas,
  sendKitchenDeltaSchema,
  type SendKitchenDeltaInput,
} from "@/schemas/pos";
import { assertEffectivePosPermission, writePosAuditLog } from "./pos-engine";
import {
  formatModifiersText,
  loadOrderDetailDto,
  parseModifiersJson,
} from "./pos-order-serializer";
import { enqueueKitchenDeltaPrintJob } from "./pos-printing-helpers";

export async function sendKitchenDeltaAction(
  rawInput: SendKitchenDeltaInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto; sentDeltaCount: number }>> {
  const parsed = sendKitchenDeltaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Orden inválida" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para enviar comandas a cocina" };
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
          lines: {
            orderBy: { createdAt: "asc" },
            include: {
              menuItem: { select: { categoryId: true, hasMedicalAllergyWarning: true } },
              prepLines: { select: { deltaQty: true } },
            },
          },
        },
      });
      if (!order) return { error: "Orden abierta no encontrada" as const };

      const sentMap = new Map<string, number>();
      const categoryByLineId = new Map<string, string | null>();
      const modsTextByLineId = new Map<string, string | null>();
      const allergyAlerts: string[] = [];
      if (order.hasAllergy && order.kitchenNote) allergyAlerts.push(order.kitchenNote);

      for (const line of order.lines) {
        sentMap.set(
          line.id,
          line.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0),
        );
        categoryByLineId.set(line.id, line.menuItem.categoryId);
        modsTextByLineId.set(
          line.id,
          formatModifiersText(parseModifiersJson(line.modifiersSnapshotJson)),
        );
        if (line.menuItem.hasMedicalAllergyWarning && Number(line.qty) > 0) {
          allergyAlerts.push(`${line.productNameSnapshot}: revisar alérgenos`);
        }
      }

      const activeLines = order.lines.filter((l) => !l.comboParentLineId);
      const deltaRes = computeKitchenLineDeltas(
        activeLines.map((l) => ({
          id: l.id,
          productNameSnapshot: l.productNameSnapshot,
          qty: Number(l.qty),
          modifiersText: modsTextByLineId.get(l.id) ?? null,
          kitchenNote: l.kitchenNote,
        })),
        sentMap,
      );

      if (!deltaRes.hasDeltas) {
        return { error: "No hay cambios pendientes por enviar a cocina" as const };
      }

      const prepPrinters = await tx.kitchenPrinter.findMany({
        where: { locationId: ctx.location.id, useType: "PREPARATION", isActive: true },
        orderBy: { createdAt: "asc" },
      });

      const grouped = new Map<
        string,
        {
          printerId: string | null;
          stationName: string;
          paperSize?: "MM_80" | "MM_58";
          deltas: typeof deltaRes.deltas;
        }
      >();

      for (const delta of deltaRes.deltas) {
        const catId = categoryByLineId.get(delta.orderLineId) ?? null;
        const matchedPrinter =
          (catId
            ? prepPrinters.find((p) => p.routedCategoryIds.includes(catId))
            : undefined) ?? prepPrinters[0];

        const key = matchedPrinter?.id ?? "__default__";
        const bucket = grouped.get(key) ?? {
          printerId: matchedPrinter?.id ?? null,
          stationName: matchedPrinter?.name ?? "Cocina",
          paperSize: matchedPrinter?.paperSize,
          deltas: [],
        };
        bucket.deltas.push(delta);
        grouped.set(key, bucket);
      }

      const baseRound = order.prepOrders.length + 1;
      const isInitialRound = order.prepOrders.length === 0;

      for (const stationGroup of grouped.values()) {
        const prepOrder = await tx.prepOrder.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            orderId: order.id,
            uuid: createId(),
            stationName: stationGroup.stationName,
            sentByEmployeeId: ctx.operator?.employeeId ?? null,
          },
        });

        for (const d of stationGroup.deltas) {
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

        const hasAdditions = stationGroup.deltas.some((d) => !d.isCancellation);
        const ticketItems: KitchenTicketItem[] = stationGroup.deltas.map((d) => ({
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
          courseName: null,
          roundNumber: baseRound,
          allergyAlerts,
          orderKitchenNote: order.kitchenNote,
          stationName: stationGroup.stationName,
          printerId: stationGroup.printerId,
          paperSize: stationGroup.paperSize,
          ticketKind: !hasAdditions
            ? "CANCELLATION"
            : isInitialRound
              ? "PREP"
              : "DELTA",
          items: ticketItems,
        });
      }

      await tx.posOrderLine.updateMany({
        where: { orderId: order.id, kdsItemStatus: "PENDING", qty: { gt: 0 } },
        data: { kdsItemStatus: "IN_PREP" },
      });

      await tx.posOrder.update({
        where: { id: order.id },
        data: { kdsStatus: "IN_PREP" },
      });

      await writePosAuditLog(tx, ctx, {
        action: "order.kitchen_delta_sent",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: { deltaCount: deltaRes.deltas.length, round: baseRound },
      });

      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar la orden" as const };
      return { order: dto, sentDeltaCount: deltaRes.deltas.length };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidatePath("/app/mesas");
    revalidatePath("/app/pedidos");
    revalidatePath("/pos");
    if (res.order.tableId) revalidatePath(`/app/mesas/${res.order.tableId}`);
    return {
      ok: true,
      data: { order: res.order, sentDeltaCount: res.sentDeltaCount },
    };
  } catch {
    return { ok: false, error: "No pudimos enviar la comanda a cocina" };
  }
}
