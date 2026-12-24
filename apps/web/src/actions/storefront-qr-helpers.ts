import { createId, type TenantTxClient } from "@dolphin/db";
import { hasMedicalAllergy } from "@dolphin/domain";
import { lockOpenTableOrders } from "@/lib/order-locks";
import type { PublicQrActiveOrderSummaryDto } from "@/components/storefront/types";
import type { SubmitQrTableOrderInput } from "@/schemas/storefront";
import {
  dispatchSelfOrderKitchenTickets,
  recalculateBranchOrderTaxes,
  type BranchPricingScope,
} from "./storefront-dispatch-helpers";
import {
  prepareSelfOrderCartLines,
  resolveBranchTaxAndPricelist,
} from "./storefront-pricing-helpers";
import {
  createDefaultQrTableOrder,
  serializeQrActiveOrderSummary,
} from "./storefront-qr-serializer";

export async function executeSubmitQrTableOrder(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  input: SubmitQrTableOrderInput,
): Promise<
  | {
      orderNumber: string;
      addedCount: number;
      alreadySynced: boolean;
      activeOrder: PublicQrActiveOrderSummaryDto;
    }
  | { error: string }
> {
  const table = await tx.restaurantTable.findFirst({
    where: {
      qrIdentifier: input.qrIdentifier,
      locationId: scope.locationId,
      isActive: true,
    },
    select: { id: true, name: true, parentTableId: true },
  });
  if (!table) {
    return { error: "Mesa QR no encontrada en esta sucursal" };
  }
  const effectiveTableId = table.parentTableId ?? table.id;

  const existingRound = await tx.prepOrder.findFirst({
    where: { uuid: input.clientRoundUuid, locationId: scope.locationId },
    select: { orderId: true, lines: { select: { id: true } } },
  });
  if (existingRound) {
    const syncedOrder = await tx.posOrder.findFirst({
      where: { id: existingRound.orderId, locationId: scope.locationId },
      select: {
        orderNumber: true,
        dailyFolio: true,
        kdsStatus: true,
        totalCents: true,
        lines: {
          where: { comboParentLineId: null, qty: { gt: 0 } },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            productNameSnapshot: true,
            qty: true,
            subtotalInclCents: true,
            modifiersSnapshotJson: true,
            kdsItemStatus: true,
          },
        },
      },
    });
    if (syncedOrder) {
      return {
        orderNumber: syncedOrder.orderNumber,
        addedCount: existingRound.lines.length,
        alreadySynced: true,
        activeOrder: serializeQrActiveOrderSummary(syncedOrder),
      };
    }
  }

  const now = new Date();
  await lockOpenTableOrders(tx, effectiveTableId);
  let order = await tx.posOrder.findFirst({
    where: {
      locationId: scope.locationId,
      tableId: effectiveTableId,
      state: "DRAFT",
      splitParentOrderId: null,
    },
    include: {
      courses: { orderBy: [{ index: "asc" }, { createdAt: "asc" }] },
      prepOrders: { select: { id: true } },
      lines: { select: { uuid: true } },
    },
  });

  const pricingCtx = await resolveBranchTaxAndPricelist(
    tx,
    scope,
    order?.pricelistId ?? undefined,
  );

  if (!order) {
    order = await createDefaultQrTableOrder(tx, scope, {
      tableId: effectiveTableId,
      customerName: input.customerName?.trim() || null,
      sessionId: pricingCtx.activeSession?.id ?? null,
      terminalConfigId: pricingCtx.terminal?.id ?? null,
      activeSessionOpenedAt: pricingCtx.activeSession?.openedAt ?? null,
      pricelistId: pricingCtx.pricelistId,
      fiscalPositionId: pricingCtx.fiscalPositionId,
    });
  }

  const cartRes = await prepareSelfOrderCartLines(
    tx,
    scope,
    input.lines,
    pricingCtx,
    now,
  );
  if (!cartRes.ok) {
    return { error: cartRes.error };
  }

  const existingLineUuids = new Set(order.lines.map((l) => l.uuid));
  const defaultCourseId = order.courses[0]?.id ?? null;
  const createdLineIdByLocalKey = new Map<string, string>();
  const prepItemsToSend: Array<{
    orderLineId: string;
    categoryId: string | null;
    productNameSnapshot: string;
    deltaQty: number;
    modifiersText: string | null;
    note: string | null;
    hasMedicalAllergyWarning: boolean;
  }> = [];

  for (const line of cartRes.lines) {
    if (existingLineUuids.has(line.clientLineUuid)) continue;
    const comboParentOrderLineId = line.comboParentLocalKey
      ? (createdLineIdByLocalKey.get(line.comboParentLocalKey) ?? null)
      : null;
    if (line.comboParentLocalKey && !comboParentOrderLineId) continue;

    const createdLine = await tx.posOrderLine.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        orderId: order.id,
        uuid: line.clientLineUuid,
        menuItemId: line.menuItemId,
        variantId: line.variantId,
        orderCourseId: defaultCourseId,
        comboParentLineId: comboParentOrderLineId,
        productNameSnapshot: line.productNameSnapshot,
        qty: line.qty,
        unitPriceCents: line.unitPriceCents,
        modifierExtraCents: line.modifierExtraCents,
        discountBps: 0,
        subtotalExclCents: 0,
        taxCents: 0,
        subtotalInclCents: 0,
        taxSnapshotJson: [],
        modifiersSnapshotJson: line.modifiersSnapshotJson,
        kitchenNote: line.kitchenNote,
        customerNote: line.customerNote,
        kdsItemStatus: "IN_PREP",
      },
    });

    createdLineIdByLocalKey.set(line.localKey, createdLine.id);
    if (!comboParentOrderLineId) {
      prepItemsToSend.push({
        orderLineId: createdLine.id,
        categoryId: line.categoryId,
        productNameSnapshot: line.productNameSnapshot,
        deltaQty: line.qty,
        modifiersText: line.modifiersText,
        note: line.kitchenNote ?? line.customerNote,
        hasMedicalAllergyWarning: line.hasMedicalAllergyWarning,
      });
    }
  }

  if (prepItemsToSend.length === 0) {
    return { error: "No hay platillos nuevos por enviar" };
  }

  const taxTotals = await recalculateBranchOrderTaxes(tx, {
    orderId: order.id,
    taxCatalog: pricingCtx.taxCatalog,
    fiscalPosition: pricingCtx.fiscalPosition,
    tipCents: order.tipCents,
    roundingDiffCents: order.roundingDiffCents,
  });

  const nextHasAllergy =
    order.hasAllergy ||
    cartRes.detectedAllergy ||
    hasMedicalAllergy(input.orderKitchenNote ?? null);

  const nextKitchenNote = input.orderKitchenNote?.trim()
    ? order.kitchenNote
      ? `${order.kitchenNote} · ${input.orderKitchenNote.trim()}`
      : input.orderKitchenNote.trim()
    : order.kitchenNote;

  await tx.posOrder.update({
    where: { id: order.id },
    data: {
      fiscalPositionId: pricingCtx.fiscalPositionId,
      subtotalExclCents: taxTotals.subtotalExclCents,
      taxCents: taxTotals.taxCents,
      totalCents: taxTotals.totalCents,
      hasAllergy: nextHasAllergy,
      kitchenNote: nextKitchenNote,
      kdsStatus: "IN_PREP",
      ...(input.customerName?.trim() && !order.customerName
        ? { customerName: input.customerName.trim() }
        : {}),
    },
  });

  await dispatchSelfOrderKitchenTickets(tx, scope, {
    orderId: order.id,
    dailyFolio: order.dailyFolio,
    serviceType: "DINE_IN",
    tableName: table.name,
    roundNumber: order.prepOrders.length + 1,
    waiterLabel: `Auto-pedido QR (${table.name})`,
    orderKitchenNote: nextKitchenNote,
    prepUuid: input.clientRoundUuid,
    lines: prepItemsToSend,
  });

  const eventPayload = {
    orderId: order.id,
    orderNumber: order.orderNumber,
    tableId: effectiveTableId,
    tableName: table.name,
    source: "MOBILE_QR",
    itemsCount: prepItemsToSend.length,
    hasAllergy: nextHasAllergy,
  };

  await Promise.all([
    tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        channel: "kds",
        eventType: "QR_ORDER_SENT",
        entityId: order.id,
        payloadJson: eventPayload,
      },
    }),
    tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        channel: "pos",
        eventType: "QR_ORDER_SENT",
        entityId: order.id,
        payloadJson: eventPayload,
      },
    }),
    tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        channel: "waiter",
        eventType: "QR_ORDER_SENT",
        entityId: order.id,
        payloadJson: eventPayload,
      },
    }),
    tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        action: "qr.table_round_sent",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: {
          tableId: effectiveTableId,
          tableName: table.name,
          itemsCount: prepItemsToSend.length,
        },
      },
    }),
  ]);

  const refreshed = await tx.posOrder.findFirstOrThrow({
    where: { id: order.id },
    select: {
      orderNumber: true,
      dailyFolio: true,
      kdsStatus: true,
      totalCents: true,
      lines: {
        where: { comboParentLineId: null, qty: { gt: 0 } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          productNameSnapshot: true,
          qty: true,
          subtotalInclCents: true,
          modifiersSnapshotJson: true,
          kdsItemStatus: true,
        },
      },
    },
  });

  return {
    orderNumber: refreshed.orderNumber,
    addedCount: prepItemsToSend.length,
    alreadySynced: false,
    activeOrder: serializeQrActiveOrderSummary(refreshed),
  };
}
