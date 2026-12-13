import {
  createId,
  StockMoveKind,
  StockMoveState,
  type TenantTxClient,
} from "@dolphin/db";
import {
  applyAvcoIncoming,
  convertQuantity,
  convertUnitPrice,
  multiplyCentsByQty,
  toDecimal,
} from "@dolphin/domain";
import type { TenantSessionContext } from "@/lib/session";
import {
  type DbAliasLike,
  type DbUomLike,
  toItemUomContext,
  toUomDefinition,
} from "./purchasing-shared";

export interface LoadedPoLineForReceipt {
  id: string;
  itemId: string;
  purchaseUomId: string;
  orderedQty: { toString(): string };
  receivedQty: { toString(): string };
  purchaseUom: DbUomLike;
  item: {
    stockUom: DbUomLike;
    uomAliases: DbAliasLike[];
  };
}

export async function applyReceiptLineUpdates(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    poId: string;
    orderNumber: string;
    receiptId: string;
    receiptNumber: string;
    deliveryNoteRef: string | null;
    vendorZoneId: string;
    destZoneId: string;
    poLine: LoadedPoLineForReceipt;
    receivedQty: string;
    unitCostCents: number;
    closePartial: boolean;
    now: Date;
  },
): Promise<ReturnType<typeof toDecimal>> {
  const { poLine, receivedQty, unitCostCents, closePartial, now } = params;
  const receivedDec = toDecimal(receivedQty);
  const priorReceivedDec = toDecimal(poLine.receivedQty.toString());
  const orderedDec = toDecimal(poLine.orderedQty.toString());
  const remainingBeforeRaw = orderedDec.minus(priorReceivedDec);
  const remainingBefore = remainingBeforeRaw.gt(0)
    ? remainingBeforeRaw
    : toDecimal(0);

  const purchaseUomDef = toUomDefinition(poLine.purchaseUom);
  const stockUomDef = toUomDefinition(poLine.item.stockUom);
  const itemUomCtx = toItemUomContext(
    poLine.item.stockUom,
    poLine.item.uomAliases,
  );

  const stockReceivedDec = convertQuantity({
    qty: receivedDec.toString(),
    fromUom: purchaseUomDef,
    toUom: stockUomDef,
    item: itemUomCtx,
  });
  if (stockReceivedDec.lte(0)) {
    throw new Error("INVALID_STOCK_QTY");
  }

  const lineTotalCostCents = multiplyCentsByQty(
    unitCostCents,
    receivedDec.toString(),
  );
  const convertedStockCost = convertUnitPrice({
    priceCents: unitCostCents,
    fromUom: purchaseUomDef,
    toUom: stockUomDef,
    item: itemUomCtx,
  });

  await tx.goodsReceiptLine.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      goodsReceiptId: params.receiptId,
      purchaseOrderLineId: poLine.id,
      itemId: poLine.itemId,
      uomId: poLine.purchaseUomId,
      expectedQty: remainingBefore.toFixed(4),
      receivedQty: receivedDec.toFixed(4),
      unitCostCents,
    },
  });

  const moveNote = params.deliveryNoteRef
    ? `Recepción ${params.receiptNumber} · OC ${params.orderNumber} · Remisión ${params.deliveryNoteRef}`
    : `Recepción ${params.receiptNumber} · OC ${params.orderNumber}`;

  await tx.stockMove.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      kind: StockMoveKind.RECEIPT,
      state: StockMoveState.DONE,
      itemId: poLine.itemId,
      srcZoneId: params.vendorZoneId,
      destZoneId: params.destZoneId,
      uomId: poLine.purchaseUomId,
      requestedQty: (remainingBefore.gt(0)
        ? remainingBefore
        : receivedDec
      ).toFixed(4),
      doneQty: receivedDec.toFixed(4),
      stockUomDoneQty: stockReceivedDec.toFixed(4),
      unitCostCents,
      totalValueCents: lineTotalCostCents,
      originType: "GoodsReceipt",
      originId: params.receiptId,
      notes: moveNote,
      doneAt: now,
      createdByUserId: ctx.actorUserId,
    },
  });

  const existingBalance = await tx.stockBalance.findUnique({
    where: {
      organizationId_zoneId_itemId: {
        organizationId: ctx.organization.id,
        zoneId: params.destZoneId,
        itemId: poLine.itemId,
      },
    },
    select: { id: true, quantity: true },
  });
  if (existingBalance) {
    const nextBalQty = toDecimal(existingBalance.quantity.toString()).plus(
      stockReceivedDec,
    );
    await tx.stockBalance.update({
      where: { id: existingBalance.id },
      data: { quantity: nextBalQty.toFixed(4) },
    });
  } else {
    await tx.stockBalance.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        zoneId: params.destZoneId,
        itemId: poLine.itemId,
        quantity: stockReceivedDec.toFixed(4),
        reservedQty: "0.0000",
      },
    });
  }

  const priorBranchState = await tx.branchItemState.findUnique({
    where: {
      organizationId_locationId_itemId: {
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        itemId: poLine.itemId,
      },
    },
    select: {
      id: true,
      onHandQty: true,
      avgUnitCostCents: true,
      avgCostSubCents: true,
      incomingQty: true,
    },
  });

  const avco = applyAvcoIncoming({
    priorQty: priorBranchState?.onHandQty.toString() ?? "0",
    priorAvgUnitCostCents: priorBranchState?.avgUnitCostCents ?? 0,
    priorAvgCostSubCents: priorBranchState?.avgCostSubCents ?? 0,
    incomingQty: stockReceivedDec.toString(),
    incomingTotalCostCents: lineTotalCostCents,
  });

  const releasedPurchaseQty = closePartial
    ? remainingBefore
    : receivedDec.lt(remainingBefore)
      ? receivedDec
      : remainingBefore;

  const releasedStockQty = releasedPurchaseQty.gt(0)
    ? convertQuantity({
        qty: releasedPurchaseQty.toString(),
        fromUom: purchaseUomDef,
        toUom: stockUomDef,
        item: itemUomCtx,
      })
    : toDecimal(0);

  const priorIncoming = toDecimal(
    priorBranchState?.incomingQty.toString() ?? "0",
  );
  const nextIncomingRaw = priorIncoming.minus(releasedStockQty);
  const nextIncoming = nextIncomingRaw.gt(0) ? nextIncomingRaw : toDecimal(0);

  if (priorBranchState) {
    await tx.branchItemState.update({
      where: { id: priorBranchState.id },
      data: {
        onHandQty: avco.newQty.toFixed(4),
        avgUnitCostCents: avco.avgUnitCostCents,
        avgCostSubCents: avco.avgCostSubCents,
        lastCostCents: convertedStockCost.unitPriceCents,
        incomingQty: nextIncoming.toFixed(4),
      },
    });
  } else {
    await tx.branchItemState.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        itemId: poLine.itemId,
        avgUnitCostCents: avco.avgUnitCostCents,
        avgCostSubCents: avco.avgCostSubCents,
        lastCostCents: convertedStockCost.unitPriceCents,
        onHandQty: avco.newQty.toFixed(4),
        reservedQty: "0.0000",
        incomingQty: "0.0000",
      },
    });
  }

  const newLineReceived = priorReceivedDec.plus(receivedDec);
  await tx.purchaseOrderLine.update({
    where: { id: poLine.id },
    data: { receivedQty: newLineReceived.toFixed(4) },
  });
  return newLineReceived;
}

export async function releaseRemainingIncomingForLine(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  poLine: LoadedPoLineForReceipt,
): Promise<void> {
  const remainingBefore = toDecimal(poLine.orderedQty.toString()).minus(
    toDecimal(poLine.receivedQty.toString()),
  );
  if (remainingBefore.lte(0)) return;

  const releasedStockQty = convertQuantity({
    qty: remainingBefore.toString(),
    fromUom: toUomDefinition(poLine.purchaseUom),
    toUom: toUomDefinition(poLine.item.stockUom),
    item: toItemUomContext(poLine.item.stockUom, poLine.item.uomAliases),
  });
  const state = await tx.branchItemState.findUnique({
    where: {
      organizationId_locationId_itemId: {
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        itemId: poLine.itemId,
      },
    },
    select: { id: true, incomingQty: true },
  });
  if (!state) return;
  const nextInc = toDecimal(state.incomingQty.toString()).minus(
    releasedStockQty,
  );
  await tx.branchItemState.update({
    where: { id: state.id },
    data: {
      incomingQty: (nextInc.gt(0) ? nextInc : toDecimal(0)).toFixed(4),
    },
  });
}
