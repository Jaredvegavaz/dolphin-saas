import { createId, Prisma, type TenantTxClient } from "@dolphin/db";
import { dispatchToKitchens, type KitchenDispatchLine } from "@/lib/kitchen-dispatch";
import type { DeliveryWebhookPayload } from "@/schemas/crm";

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
  lines: readonly KitchenDispatchLine[],
  hasAllergy: boolean,
): Promise<void> {
  await dispatchToKitchens(
    tx,
    {
      organizationId: target.organizationId,
      organizationName: target.organizationName,
      locationId: target.locationId,
      timezone: target.locationTimezone,
      senderName: `${payload.platform} #${payload.externalOrderId}`,
      senderEmployeeId: null,
    },
    {
      orderId: order.id,
      dailyFolio: order.dailyFolio,
      serviceType: "DELIVERY",
      tableName: null,
      lines,
      ticketKind: "PREP",
      roundNumber: 1,
      allergyAlerts: hasAllergy ? ["Revisar notas de alergia en pedido"] : [],
      orderKitchenNote: order.kitchenNote,
      prepUuid: `${orderUuid}:prep:0`,
    },
  );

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
