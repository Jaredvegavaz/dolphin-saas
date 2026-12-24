"use server";

import {
  createId,
  PurchaseOrderState,
  withTenantTransaction,
} from "@dolphin/db";
import {
  convertQuantity,
  toDecimal,
  UomConversionError,
} from "@dolphin/domain";
import {
  transitionPurchaseOrderSchema,
  type TransitionPurchaseOrderInput,
} from "@/schemas/purchasing";
import {
  authorizePurchasingAction,
  parseExpectedDateInput,
  type PurchasingActionResult,
  revalidatePurchasingPaths,
  toItemUomContext,
  toUomDefinition,
  writePurchasingAuditLog,
} from "./purchasing-shared";

export async function sendPurchaseOrderAction(
  rawInput: TransitionPurchaseOrderInput,
): Promise<PurchasingActionResult<{ id: string; state: PurchaseOrderState }>> {
  const parsed = transitionPurchaseOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Orden de compra inválida" };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  try {
    const updated = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const po = await tx.purchaseOrder.findFirst({
          where: {
            id: parsed.data.purchaseOrderId,
            locationId: auth.ctx.location.id,
          },
          select: { id: true, state: true, orderNumber: true },
        });
        if (!po) throw new Error("PO_NOT_FOUND");
        if (po.state !== PurchaseOrderState.DRAFT) {
          throw new Error("INVALID_STATE");
        }

        const saved = await tx.purchaseOrder.update({
          where: { id: po.id },
          data: {
            state: PurchaseOrderState.SENT,
            sentAt: new Date(),
            ...(parsed.data.vendorRef !== undefined
              ? { vendorRef: parsed.data.vendorRef }
              : {}),
            ...(parsed.data.expectedAt !== undefined
              ? { expectedAt: parseExpectedDateInput(parsed.data.expectedAt) }
              : {}),
            ...(parsed.data.notes !== undefined
              ? { notes: parsed.data.notes }
              : {}),
          },
          select: { id: true, state: true },
        });

        await writePurchasingAuditLog(tx, auth.ctx, {
          action: "purchasing.po.sent",
          entityType: "PurchaseOrder",
          entityId: saved.id,
          metadata: { orderNumber: po.orderNumber },
        });
        return saved;
      },
    );

    revalidatePurchasingPaths();
    return { ok: true, data: updated };
  } catch (error) {
    if (error instanceof Error && error.message === "PO_NOT_FOUND") {
      return { ok: false, error: "Orden de compra no encontrada" };
    }
    if (error instanceof Error && error.message === "INVALID_STATE") {
      return {
        ok: false,
        error: "Solo las órdenes en borrador pueden marcarse como enviadas",
      };
    }
    return { ok: false, error: "No fue posible enviar la orden" };
  }
}

export async function confirmPurchaseOrderAction(
  rawInput: TransitionPurchaseOrderInput,
): Promise<PurchasingActionResult<{ id: string; state: PurchaseOrderState }>> {
  const parsed = transitionPurchaseOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Orden de compra inválida" };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  try {
    const updated = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const po = await tx.purchaseOrder.findFirst({
          where: {
            id: parsed.data.purchaseOrderId,
            locationId: auth.ctx.location.id,
          },
          include: {
            lines: {
              include: {
                purchaseUom: true,
                item: {
                  include: {
                    stockUom: true,
                    uomAliases: { include: { uom: true } },
                  },
                },
              },
            },
          },
        });
        if (!po) throw new Error("PO_NOT_FOUND");
        if (
          po.state !== PurchaseOrderState.DRAFT &&
          po.state !== PurchaseOrderState.SENT
        ) {
          throw new Error("INVALID_STATE");
        }

        const incomingByItem = new Map<string, ReturnType<typeof toDecimal>>();
        for (const line of po.lines) {
          const remainingPurchase = toDecimal(line.orderedQty.toString()).minus(
            toDecimal(line.receivedQty.toString()),
          );
          if (remainingPurchase.lte(0)) continue;

          const stockIncrement = convertQuantity({
            qty: remainingPurchase.toString(),
            fromUom: toUomDefinition(line.purchaseUom),
            toUom: toUomDefinition(line.item.stockUom),
            item: toItemUomContext(line.item.stockUom, line.item.uomAliases),
          });
          const prev = incomingByItem.get(line.itemId) ?? toDecimal(0);
          incomingByItem.set(line.itemId, prev.plus(stockIncrement));
        }

        for (const [itemId, inc] of incomingByItem.entries()) {
          if (inc.lte(0)) continue;
          const existing = await tx.branchItemState.findUnique({
            where: {
              organizationId_locationId_itemId: {
                organizationId: auth.ctx.organization.id,
                locationId: auth.ctx.location.id,
                itemId,
              },
            },
            select: { id: true, incomingQty: true },
          });
          if (existing) {
            const nextIncoming = toDecimal(
              existing.incomingQty.toString(),
            ).plus(inc);
            await tx.branchItemState.update({
              where: { id: existing.id },
              data: { incomingQty: nextIncoming.toFixed(4) },
            });
          } else {
            await tx.branchItemState.create({
              data: {
                id: createId(),
                organizationId: auth.ctx.organization.id,
                locationId: auth.ctx.location.id,
                itemId,
                avgUnitCostCents: 0,
                avgCostSubCents: 0,
                lastCostCents: 0,
                onHandQty: "0.0000",
                reservedQty: "0.0000",
                incomingQty: inc.toFixed(4),
              },
            });
          }
        }

        const now = new Date();
        const saved = await tx.purchaseOrder.update({
          where: { id: po.id },
          data: {
            state: PurchaseOrderState.CONFIRMED,
            sentAt: po.sentAt ?? now,
            confirmedAt: now,
            ...(parsed.data.vendorRef !== undefined
              ? { vendorRef: parsed.data.vendorRef }
              : {}),
            ...(parsed.data.expectedAt !== undefined
              ? { expectedAt: parseExpectedDateInput(parsed.data.expectedAt) }
              : {}),
          },
          select: { id: true, state: true },
        });

        await writePurchasingAuditLog(tx, auth.ctx, {
          action: "purchasing.po.confirmed",
          entityType: "PurchaseOrder",
          entityId: saved.id,
          metadata: { orderNumber: po.orderNumber },
        });
        return saved;
      },
    );

    revalidatePurchasingPaths();
    return { ok: true, data: updated };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return {
        ok: false,
        error: "Error de conversión de unidades al confirmar la orden",
      };
    }
    if (error instanceof Error && error.message === "PO_NOT_FOUND") {
      return { ok: false, error: "Orden de compra no encontrada" };
    }
    if (error instanceof Error && error.message === "INVALID_STATE") {
      return {
        ok: false,
        error: "Solo órdenes en borrador o enviadas pueden confirmarse",
      };
    }
    return { ok: false, error: "No fue posible confirmar la orden" };
  }
}

export async function cancelPurchaseOrderAction(
  rawInput: TransitionPurchaseOrderInput,
): Promise<PurchasingActionResult<{ id: string; state: PurchaseOrderState }>> {
  const parsed = transitionPurchaseOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Orden de compra inválida" };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  try {
    const updated = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const po = await tx.purchaseOrder.findFirst({
          where: {
            id: parsed.data.purchaseOrderId,
            locationId: auth.ctx.location.id,
          },
          include: {
            lines: {
              include: {
                purchaseUom: true,
                item: {
                  include: {
                    stockUom: true,
                    uomAliases: { include: { uom: true } },
                  },
                },
              },
            },
          },
        });
        if (!po) throw new Error("PO_NOT_FOUND");
        if (
          po.state === PurchaseOrderState.RECEIVED ||
          po.state === PurchaseOrderState.BILLED ||
          po.state === PurchaseOrderState.CANCELLED
        ) {
          throw new Error("INVALID_STATE");
        }

        if (
          po.state === PurchaseOrderState.CONFIRMED ||
          po.state === PurchaseOrderState.PARTIAL
        ) {
          const releaseByItem = new Map<
            string,
            ReturnType<typeof toDecimal>
          >();
          for (const line of po.lines) {
            const remaining = toDecimal(line.orderedQty.toString()).minus(
              toDecimal(line.receivedQty.toString()),
            );
            if (remaining.lte(0)) continue;
            const stockRelease = convertQuantity({
              qty: remaining.toString(),
              fromUom: toUomDefinition(line.purchaseUom),
              toUom: toUomDefinition(line.item.stockUom),
              item: toItemUomContext(line.item.stockUom, line.item.uomAliases),
            });
            const prev = releaseByItem.get(line.itemId) ?? toDecimal(0);
            releaseByItem.set(line.itemId, prev.plus(stockRelease));
          }

          for (const [itemId, releaseDec] of releaseByItem.entries()) {
            const state = await tx.branchItemState.findUnique({
              where: {
                organizationId_locationId_itemId: {
                  organizationId: auth.ctx.organization.id,
                  locationId: auth.ctx.location.id,
                  itemId,
                },
              },
              select: { id: true, incomingQty: true },
            });
            if (!state) continue;
            const next = toDecimal(state.incomingQty.toString()).minus(
              releaseDec,
            );
            await tx.branchItemState.update({
              where: { id: state.id },
              data: {
                incomingQty: (next.gt(0) ? next : toDecimal(0)).toFixed(4),
              },
            });
          }
        }

        const saved = await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { state: PurchaseOrderState.CANCELLED },
          select: { id: true, state: true },
        });

        await writePurchasingAuditLog(tx, auth.ctx, {
          action: "purchasing.po.cancelled",
          entityType: "PurchaseOrder",
          entityId: saved.id,
          metadata: { orderNumber: po.orderNumber, previousState: po.state },
        });
        return saved;
      },
    );

    revalidatePurchasingPaths();
    return { ok: true, data: updated };
  } catch (error) {
    if (error instanceof Error && error.message === "PO_NOT_FOUND") {
      return { ok: false, error: "Orden de compra no encontrada" };
    }
    if (error instanceof Error && error.message === "INVALID_STATE") {
      return {
        ok: false,
        error: "No es posible cancelar una orden recibida o ya cancelada",
      };
    }
    return { ok: false, error: "No fue posible cancelar la orden" };
  }
}
