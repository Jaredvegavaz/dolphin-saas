"use server";

import {
  createId,
  GoodsReceiptState,
  PurchaseOrderState,
  StorageZoneUsage,
  withTenantTransaction,
} from "@dolphin/db";
import { toDecimal, UomConversionError } from "@dolphin/domain";
import { resolveRequiredActorUserId } from "@/lib/session";
import {
  postGoodsReceiptSchema,
  type PostGoodsReceiptInput,
} from "@/schemas/purchasing";
import {
  applyReceiptLineUpdates,
  releaseRemainingIncomingForLine,
} from "./purchasing-receiving-helpers";
import {
  authorizePurchasingAction,
  ensureVendorStorageZone,
  generateNextReceiptNumber,
  type PurchasingActionResult,
  revalidatePurchasingPaths,
  writePurchasingAuditLog,
} from "./purchasing-shared";

export async function postGoodsReceiptAction(
  rawInput: PostGoodsReceiptInput,
): Promise<
  PurchasingActionResult<{
    receiptId: string;
    receiptNumber: string;
    purchaseOrderState: PurchaseOrderState;
  }>
> {
  const parsed = postGoodsReceiptSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Revisa los datos de la recepción",
    };
  }

  const auth = await authorizePurchasingAction("receive");
  if (!auth.ok) return auth;

  const input = parsed.data;
  try {
    const result = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const [po, destZone] = await Promise.all([
          tx.purchaseOrder.findFirst({
            where: {
              id: input.purchaseOrderId,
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
          }),
          tx.storageZone.findFirst({
            where: {
              id: input.destZoneId,
              locationId: auth.ctx.location.id,
              usage: StorageZoneUsage.INTERNAL,
              isActive: true,
            },
            select: { id: true, name: true },
          }),
        ]);

        if (!po) throw new Error("PO_NOT_FOUND");
        if (
          po.state !== PurchaseOrderState.CONFIRMED &&
          po.state !== PurchaseOrderState.PARTIAL
        ) {
          throw new Error("INVALID_PO_STATE");
        }
        if (!destZone) throw new Error("ZONE_NOT_FOUND");

        const vendorZone = await ensureVendorStorageZone(tx, auth.ctx);
        const poLineMap = new Map(po.lines.map((l) => [l.id, l]));
        for (const submitted of input.lines) {
          if (!poLineMap.has(submitted.purchaseOrderLineId)) {
            throw new Error("PO_LINE_NOT_FOUND");
          }
        }

        const now = new Date();
        const receiptNumber = await generateNextReceiptNumber(
          tx,
          auth.ctx.organization.id,
          now,
        );

        const receipt = await tx.goodsReceipt.create({
          data: {
            id: createId(),
            organizationId: auth.ctx.organization.id,
            locationId: auth.ctx.location.id,
            purchaseOrderId: po.id,
            destZoneId: destZone.id,
            receiptNumber,
            deliveryNoteRef: input.deliveryNoteRef,
            state: GoodsReceiptState.POSTED,
            receivedAt: now,
            receivedByUserId: await resolveRequiredActorUserId(tx, auth.ctx),
          },
          select: { id: true, receiptNumber: true },
        });

        const updatedLineReceivedMap = new Map<
          string,
          ReturnType<typeof toDecimal>
        >();
        for (const poLine of po.lines) {
          updatedLineReceivedMap.set(
            poLine.id,
            toDecimal(poLine.receivedQty.toString()),
          );
        }

        const handledLineIds = new Set<string>();

        for (const submitted of input.lines) {
          const poLine = poLineMap.get(submitted.purchaseOrderLineId)!;
          if (toDecimal(submitted.receivedQty).lte(0)) continue;
          handledLineIds.add(poLine.id);

          const newReceived = await applyReceiptLineUpdates(tx, auth.ctx, {
            poId: po.id,
            orderNumber: po.orderNumber,
            receiptId: receipt.id,
            receiptNumber: receipt.receiptNumber,
            deliveryNoteRef: input.deliveryNoteRef,
            vendorZoneId: vendorZone.id,
            destZoneId: destZone.id,
            poLine,
            receivedQty: submitted.receivedQty,
            unitCostCents: submitted.unitCostCents,
            closePartial: input.closePartial,
            now,
          });
          updatedLineReceivedMap.set(poLine.id, newReceived);
        }

        if (input.closePartial) {
          for (const poLine of po.lines) {
            if (!handledLineIds.has(poLine.id)) {
              await releaseRemainingIncomingForLine(tx, auth.ctx, poLine);
            }
          }
        }

        const allComplete = po.lines.every((l) => {
          const totalRec = updatedLineReceivedMap.get(l.id) ?? toDecimal(0);
          return totalRec.gte(toDecimal(l.orderedQty.toString()));
        });
        const nextPoState =
          input.closePartial || allComplete
            ? PurchaseOrderState.RECEIVED
            : PurchaseOrderState.PARTIAL;

        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { state: nextPoState },
        });

        await writePurchasingAuditLog(tx, auth.ctx, {
          action: "purchasing.goods_receipt.posted",
          entityType: "GoodsReceipt",
          entityId: receipt.id,
          metadata: {
            receiptNumber: receipt.receiptNumber,
            purchaseOrderId: po.id,
            orderNumber: po.orderNumber,
            destZoneId: destZone.id,
            closePartial: input.closePartial,
            nextPoState,
          },
        });

        return {
          receiptId: receipt.id,
          receiptNumber: receipt.receiptNumber,
          purchaseOrderState: nextPoState,
        };
      },
    );

    revalidatePurchasingPaths();
    return { ok: true, data: result };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return {
        ok: false,
        error: "Error de conversión entre unidad de compra y unidad de almacén",
      };
    }
    if (error instanceof Error) {
      if (error.message === "PO_NOT_FOUND") {
        return { ok: false, error: "Orden de compra no encontrada" };
      }
      if (error.message === "INVALID_PO_STATE") {
        return {
          ok: false,
          error:
            "Confirma la orden de compra antes de recibir mercancía en puerta",
        };
      }
      if (error.message === "ZONE_NOT_FOUND") {
        return { ok: false, error: "Zona destino de almacenamiento inválida" };
      }
      if (error.message === "PO_LINE_NOT_FOUND") {
        return {
          ok: false,
          error: "Una línea recibida no pertenece a esta orden de compra",
        };
      }
    }
    return {
      ok: false,
      error: "No fue posible registrar la recepción de mercancía",
    };
  }
}
