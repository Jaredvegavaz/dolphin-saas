import { createId, Prisma, type TenantTxClient } from "@dolphin/db";
import {
  bufferToBase64,
  buildKitchenTicket,
  generateEscPosBuffer,
  type KitchenTicketItem,
} from "@dolphin/printing";
import type { DeliveryWebhookPayload } from "@/schemas/crm";

export interface DispatchLineInput {
  idx: number;
  lineId: string;
  categoryId: string | null;
  productNameSnapshot: string;
  qty: number;
  notes: string | null;
}

export interface PrepPrinterInfo {
  id: string;
  name: string;
  paperSize: "MM_80" | "MM_58";
  routedCategoryIds: string[];
}

export interface DispatchTargetInfo {
  organizationId: string;
  locationId: string;
  organizationName: string;
  locationTimezone: string;
}

export async function dispatchDeliveryOrderToKitchen(
  tx: TenantTxClient,
  target: DispatchTargetInfo,
  payload: DeliveryWebhookPayload,
  order: {
    id: string;
    orderNumber: string;
    ticketCode: string;
    dailyFolio: number;
    totalCents: number;
    kitchenNote: string | null;
  },
  orderUuid: string,
  resolvedLines: readonly DispatchLineInput[],
  prepPrinters: readonly PrepPrinterInfo[],
  hasAllergy: boolean,
  now: Date,
): Promise<void> {
  const stationBuckets = new Map<
    string,
    {
      printerId: string | null;
      stationName: string;
      paperSize: "MM_80" | "MM_58";
      lines: DispatchLineInput[];
    }
  >();

  for (const line of resolvedLines) {
    const matchedPrinter =
      (line.categoryId
        ? prepPrinters.find((p) => p.routedCategoryIds.includes(line.categoryId!))
        : undefined) ?? prepPrinters[0];

    const key = matchedPrinter?.id ?? "__default__";
    const bucket = stationBuckets.get(key) ?? {
      printerId: matchedPrinter?.id ?? null,
      stationName: matchedPrinter?.name ?? "Cocina",
      paperSize: matchedPrinter?.paperSize ?? "MM_80",
      lines: [],
    };
    bucket.lines.push(line);
    stationBuckets.set(key, bucket);
  }

  let stationIdx = 0;
  for (const bucket of stationBuckets.values()) {
    const prepOrder = await tx.prepOrder.create({
      data: {
        id: createId(),
        organizationId: target.organizationId,
        locationId: target.locationId,
        orderId: order.id,
        uuid: `${orderUuid}:prep:${stationIdx}`,
        stationName: bucket.stationName,
      },
    });
    stationIdx += 1;

    for (const line of bucket.lines) {
      await tx.prepLine.create({
        data: {
          id: createId(),
          organizationId: target.organizationId,
          prepOrderId: prepOrder.id,
          orderLineId: line.lineId,
          uuid: `${orderUuid}:prepline:${line.idx}`,
          productNameSnapshot: line.productNameSnapshot,
          deltaQty: line.qty,
          note: line.notes,
          isCancellation: false,
        },
      });
    }

    const ticketItems: KitchenTicketItem[] = bucket.lines.map((line) => ({
      quantity: line.qty,
      name: line.productNameSnapshot,
      action: "ADD",
      notes: line.notes,
    }));

    const formatted = buildKitchenTicket(
      {
        businessName: target.organizationName,
        stationName: bucket.stationName,
        ticketKind: "PREP",
        folio: order.dailyFolio,
        roundNumber: 1,
        orderType: "DELIVERY",
        waiterName: `${payload.platform} #${payload.externalOrderId}`,
        createdAt: now,
        timeZone: target.locationTimezone,
        allergyAlerts: hasAllergy ? ["Revisar notas de alergia en pedido"] : [],
        notes: order.kitchenNote,
        items: ticketItems,
      },
      bucket.paperSize === "MM_58" ? "58mm" : "80mm",
    );

    const escpos = generateEscPosBuffer({
      text: formatted.text,
      cut: true,
      openCashDrawer: false,
    });

    await tx.printJob.create({
      data: {
        id: createId(),
        organizationId: target.organizationId,
        locationId: target.locationId,
        printerId: bucket.printerId,
        orderId: order.id,
        jobType: "KITCHEN_DELTA",
        status: "PENDING",
        payloadText: formatted.text,
        escposBase64: bufferToBase64(escpos),
      },
    });
  }

  const realtimePayload = {
    orderId: order.id,
    orderNumber: order.orderNumber,
    ticketCode: order.ticketCode,
    dailyFolio: order.dailyFolio,
    platform: payload.platform,
    externalOrderId: payload.externalOrderId,
    source: "DELIVERY_APP",
    serviceType: "DELIVERY",
    totalCents: order.totalCents,
    isPrepaid: payload.isPrepaid,
  } as Prisma.InputJsonValue;

  await Promise.all([
    tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: target.organizationId,
        locationId: target.locationId,
        channel: "kds",
        eventType: "kds.delivery_order_received",
        entityId: order.id,
        payloadJson: realtimePayload,
      },
    }),
    tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: target.organizationId,
        locationId: target.locationId,
        channel: "pos",
        eventType: "pos.delivery_order_received",
        entityId: order.id,
        payloadJson: realtimePayload,
      },
    }),
    tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: target.organizationId,
        locationId: target.locationId,
        action: "order.delivery_webhook_received",
        entityType: "PosOrder",
        entityId: order.id,
        metadata: realtimePayload,
      },
    }),
  ]);
}
