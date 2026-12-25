"use server";

import { revalidatePath } from "next/cache";
import { createId, withTenantTransaction } from "@dolphin/db";
import type {
  PublicQrActiveOrderSummaryDto,
  StorefrontActionResult,
} from "@/components/storefront/types";
import { CALL_WAITER_LIMIT, QR_ORDER_LIMIT, takeAttempt } from "@/lib/attempt-limit";
import {
  callWaiterFromQrSchema,
  submitQrTableOrderSchema,
  type CallWaiterFromQrInput,
  type SubmitQrTableOrderInput,
} from "@/schemas/storefront";
import type { BranchPricingScope } from "./storefront-dispatch-helpers";
import { resolvePublicStorefrontTarget } from "./storefront-public-queries";
import { executeSubmitQrTableOrder } from "./storefront-qr-helpers";

export async function submitQrTableOrderAction(
  rawInput: SubmitQrTableOrderInput,
): Promise<
  StorefrontActionResult<{
    orderNumber: string;
    addedCount: number;
    alreadySynced: boolean;
    activeOrder: PublicQrActiveOrderSummaryDto;
  }>
> {
  const parsed = submitQrTableOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pedido en mesa inválido",
    };
  }

  const attempt = takeAttempt(QR_ORDER_LIMIT, `${parsed.data.slug}:${parsed.data.qrIdentifier}`);
  if (!attempt.ok) return attempt;

  const target = await resolvePublicStorefrontTarget(parsed.data.slug);
  if (!target || !target.isPublished) {
    return { ok: false, error: "Menú QR no disponible" };
  }
  if (!target.header.qrSelfOrderEnabled) {
    return {
      ok: false,
      error: "El auto-pedido en mesa está desactivado en esta sucursal",
    };
  }
  if (!target.header.isOpen) {
    return {
      ok: false,
      error: "La sucursal se encuentra cerrada en este momento",
    };
  }

  const scope: BranchPricingScope = {
    organizationId: target.organizationId,
    locationId: target.locationId,
    organizationName: target.header.organizationName,
    locationSlug: target.locationSlug,
    timezone: target.header.timezone,
    taxZone: target.taxZone,
  };

  try {
    const res = await withTenantTransaction(
      { organizationId: target.organizationId, locationId: target.locationId },
      (tx) => executeSubmitQrTableOrder(tx, scope, parsed.data),
    );

    if ("error" in res) {
      return { ok: false, error: res.error };
    }

    revalidatePath("/cocina");
    revalidatePath("/meseros");
    revalidatePath("/pos");
    revalidatePath("/app/mesas");
    revalidatePath("/app/pedidos");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos enviar tu ronda a cocina" };
  }
}

export async function callWaiterFromQrAction(
  rawInput: CallWaiterFromQrInput,
): Promise<StorefrontActionResult<{ tableName: string }>> {
  const parsed = callWaiterFromQrSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Solicitud inválida" };
  }

  const attempt = takeAttempt(CALL_WAITER_LIMIT, `${parsed.data.slug}:${parsed.data.qrIdentifier}`);
  if (!attempt.ok) return attempt;

  const target = await resolvePublicStorefrontTarget(parsed.data.slug);
  if (!target || !target.isPublished || !target.header.qrSelfOrderEnabled) {
    return { ok: false, error: "Auto-pedido QR no disponible" };
  }

  try {
    const res = await withTenantTransaction(
      { organizationId: target.organizationId, locationId: target.locationId },
      async (tx) => {
        const table = await tx.restaurantTable.findFirst({
          where: {
            qrIdentifier: parsed.data.qrIdentifier,
            locationId: target.locationId,
            isActive: true,
          },
          select: { id: true, name: true, parentTableId: true },
        });
        if (!table) {
          return { error: "Mesa QR no encontrada" as const };
        }
        const effectiveTableId = table.parentTableId ?? table.id;
        const activeOrder = await tx.posOrder.findFirst({
          where: {
            locationId: target.locationId,
            tableId: effectiveTableId,
            state: "DRAFT",
            splitParentOrderId: null,
          },
          select: { id: true },
        });

        const messageText =
          parsed.data.note?.trim() ||
          `Comensal en ${table.name} solicita atención del mesero`;

        const msg = await tx.kitchenMessage.create({
          data: {
            id: createId(),
            organizationId: target.organizationId,
            locationId: target.locationId,
            orderId: activeOrder?.id ?? null,
            tableName: table.name,
            message: messageText,
            status: "ACTIVE",
            sentByEmployeeId: null,
            sentByName: `QR · ${table.name}`,
          },
        });

        const payload = {
          messageId: msg.id,
          tableId: effectiveTableId,
          tableName: table.name,
          message: messageText,
        };

        await Promise.all([
          tx.realtimeEvent.create({
            data: {
              id: createId(),
              organizationId: target.organizationId,
              locationId: target.locationId,
              channel: "waiter",
              eventType: "QR_WAITER_CALLED",
              entityId: msg.id,
              payloadJson: payload,
            },
          }),
          tx.realtimeEvent.create({
            data: {
              id: createId(),
              organizationId: target.organizationId,
              locationId: target.locationId,
              channel: "pos",
              eventType: "QR_WAITER_CALLED",
              entityId: msg.id,
              payloadJson: payload,
            },
          }),
        ]);

        return { tableName: table.name };
      },
    );

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }
    revalidatePath("/meseros");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos enviar el aviso al mesero" };
  }
}
