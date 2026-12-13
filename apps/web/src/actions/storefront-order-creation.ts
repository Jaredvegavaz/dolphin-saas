import { createId, Prisma, type TenantTxClient } from "@dolphin/db";
import {
  computeOrderTaxes,
  hasMedicalAllergy,
  type TaxableOrderLineInput,
} from "@dolphin/domain";
import { matchDeliveryZoneForPostalCode } from "@/lib/storefront/delivery-zones";
import { evaluateCouponEligibility } from "@/lib/storefront/pricing";
import { generatePublicTrackingToken } from "@/lib/storefront/tokens";
import type { CreateStorefrontOrderInput } from "@/schemas/storefront";
import { upsertStorefrontCustomerAndVisit } from "./storefront-customer-helpers";
import {
  allocateBranchDailyOrderMeta,
  dispatchSelfOrderKitchenTickets,
  type BranchPricingScope,
} from "./storefront-dispatch-helpers";
import {
  prepareSelfOrderCartLines,
  resolveBranchTaxAndPricelist,
} from "./storefront-pricing-helpers";

export async function executeCreateStorefrontOrder(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  input: CreateStorefrontOrderInput,
  normalizedPhone: string,
): Promise<
  | {
      orderNumber: string;
      trackingToken: string;
      redirectUrl: string;
    }
  | { error: string }
> {
  const duplicate = await tx.posOrder.findFirst({
    where: {
      uuid: input.clientOrderUuid,
      locationId: scope.locationId,
    },
    select: { id: true, orderNumber: true },
  });
  if (duplicate) {
    return {
      error: `El pedido #${duplicate.orderNumber} ya fue registrado anteriormente.`,
    };
  }

  const now = new Date();
  const pricingCtx = await resolveBranchTaxAndPricelist(tx, scope);
  const cartRes = await prepareSelfOrderCartLines(
    tx,
    scope,
    input.items,
    pricingCtx,
    now,
  );
  if (!cartRes.ok) {
    return { error: cartRes.error };
  }

  let deliveryFeeCents = 0;
  let matchedZoneName: string | null = null;
  if (input.serviceType === "DELIVERY") {
    const zones = await tx.deliveryZone.findMany({
      where: { locationId: scope.locationId, isActive: true },
      orderBy: [{ feeCents: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        postalCodes: true,
        feeCents: true,
        freeDeliveryOverCents: true,
        minOrderCents: true,
        estimatedMinutes: true,
        isActive: true,
      },
    });
    const match = matchDeliveryZoneForPostalCode(
      zones,
      input.postalCode ?? "",
      cartRes.itemsSubtotalInclCents,
    );
    if (!match.covered) {
      return {
        error: "Tu código postal está fuera de nuestras zonas de entrega activas",
      };
    }
    if (!match.meetsMinOrder) {
      return {
        error: `El pedido mínimo para ${match.zone.name} es mayor al subtotal actual`,
      };
    }
    deliveryFeeCents = match.feeCents;
    matchedZoneName = match.zone.name;
  }

  let discountCents = 0;
  let appliedCouponCode: string | null = null;
  if (input.couponCode && input.couponCode.length > 0) {
    const coupon = await tx.loyaltyCoupon.findFirst({
      where: { code: input.couponCode, isActive: true },
    });
    const evalRes = evaluateCouponEligibility(
      coupon,
      cartRes.itemsSubtotalInclCents,
      now,
    );
    if (!evalRes.valid) {
      return { error: evalRes.error };
    }

    const updatedCoupon = await tx.loyaltyCoupon.updateMany({
      where: {
        id: evalRes.couponId,
        isActive: true,
        ...(coupon?.maxUses !== null
          ? { usedCount: { lt: coupon!.maxUses } }
          : {}),
      },
      data: { usedCount: { increment: 1 } },
    });
    if (updatedCoupon.count !== 1) {
      return { error: "Este cupón ya alcanzó su límite de usos" };
    }

    discountCents = evalRes.discountCents;
    appliedCouponCode = evalRes.code;
  }

  const serviceFeeDelta = deliveryFeeCents - discountCents;
  const taxInputs: TaxableOrderLineInput[] = cartRes.lines.map((line) => ({
    lineId: line.localKey,
    unitPriceCents: line.isZeroComboParent
      ? 0
      : line.unitPriceCents + line.modifierExtraCents,
    qty: line.qty,
    discountBps: 0,
    taxes: line.isZeroComboParent
      ? []
      : (cartRes.effectiveTaxesByLocalKey.get(line.localKey) ?? []),
  }));

  const finalOrderTax = computeOrderTaxes(
    taxInputs,
    serviceFeeDelta !== 0
      ? { serviceFee: { amountCents: serviceFeeDelta, priceInclude: true } }
      : undefined,
  );

  const folioMeta = await allocateBranchDailyOrderMeta(
    tx,
    scope,
    pricingCtx.activeSession?.openedAt ?? null,
  );

  const noteParts: string[] = [];
  if (input.serviceType === "DELIVERY") {
    noteParts.push(
      `Entrega CP ${input.postalCode} (${matchedZoneName ?? "Zona"}): ${input.deliveryAddress}`,
    );
    if (input.deliveryNotes) noteParts.push(`Ref: ${input.deliveryNotes}`);
    noteParts.push("Pago al recibir");
  } else {
    noteParts.push("Recoger en sucursal · Pago al recoger");
  }
  if (appliedCouponCode) noteParts.push(`Cupón: ${appliedCouponCode}`);

  const orderCustomerNote = noteParts.join(" · ").slice(0, 500);
  const hasAllergy =
    cartRes.detectedAllergy || hasMedicalAllergy(input.deliveryNotes ?? null);

  const createdOrder = await tx.posOrder.create({
    data: {
      id: createId(),
      organizationId: scope.organizationId,
      locationId: scope.locationId,
      uuid: input.clientOrderUuid,
      sessionId: pricingCtx.activeSession?.id ?? null,
      terminalConfigId: pricingCtx.terminal?.id ?? null,
      orderNumber: folioMeta.orderNumber,
      dailyFolio: folioMeta.dailyFolio,
      ticketCode: folioMeta.ticketCode,
      state: "DRAFT",
      serviceType: input.serviceType,
      source: "STOREFRONT",
      guestCount: 1,
      customerName: input.customerName,
      customerPhone: normalizedPhone,
      pricelistId: pricingCtx.pricelistId,
      fiscalPositionId: pricingCtx.fiscalPositionId,
      subtotalExclCents: finalOrderTax.amountSubtotalCents,
      taxCents: finalOrderTax.amountTaxCents,
      discountCents,
      tipCents: 0,
      roundingDiffCents: 0,
      totalCents: finalOrderTax.amountTotalCents,
      paidCents: 0,
      changeCents: 0,
      customerNote: orderCustomerNote,
      kitchenNote: input.deliveryNotes ?? null,
      hasAllergy,
      kdsStatus: "PENDING",
    },
  });

  const baseByLocalKey = new Map(
    cartRes.baseTaxComputation.lines.map((l) => [l.lineId, l]),
  );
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
    const lineTaxRes = baseByLocalKey.get(line.localKey);
    const effTaxes = cartRes.effectiveTaxesByLocalKey.get(line.localKey) ?? [];
    const taxSnapshot = effTaxes.map((t) => ({
      id: t.id,
      code: t.receiptLabel ?? t.name,
      name: t.name,
      taxCategory: t.taxCategory,
      rateBps: t.rateBps,
      priceInclude: t.priceInclude,
      includeBaseAmount: t.includeBaseAmount,
      isBaseAffected: t.isBaseAffected,
      sequence: t.sequence,
    }));

    const comboParentOrderLineId = line.comboParentLocalKey
      ? (createdLineIdByLocalKey.get(line.comboParentLocalKey) ?? null)
      : null;

    const createdLine = await tx.posOrderLine.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        orderId: createdOrder.id,
        uuid: line.clientLineUuid,
        menuItemId: line.menuItemId,
        variantId: line.variantId,
        comboParentLineId: comboParentOrderLineId,
        productNameSnapshot: line.productNameSnapshot,
        qty: line.qty,
        unitPriceCents: line.unitPriceCents,
        modifierExtraCents: line.modifierExtraCents,
        discountBps: 0,
        subtotalExclCents: lineTaxRes?.subtotalExclCents ?? 0,
        taxCents: lineTaxRes?.taxCents ?? 0,
        subtotalInclCents: lineTaxRes?.subtotalInclCents ?? 0,
        taxSnapshotJson: taxSnapshot as Prisma.InputJsonValue,
        modifiersSnapshotJson: line.modifiersSnapshotJson,
        kitchenNote: line.kitchenNote,
        customerNote: line.customerNote,
        kdsItemStatus: "PENDING",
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

  await dispatchSelfOrderKitchenTickets(tx, scope, {
    orderId: createdOrder.id,
    dailyFolio: createdOrder.dailyFolio,
    serviceType: input.serviceType,
    tableName: null,
    roundNumber: 1,
    waiterLabel: "Tienda en línea",
    orderKitchenNote: orderCustomerNote,
    prepUuid: createId(),
    lines: prepItemsToSend,
  });

  await upsertStorefrontCustomerAndVisit(tx, {
    organizationId: scope.organizationId,
    locationId: scope.locationId,
    customerName: input.customerName,
    customerEmail: input.customerEmail?.trim() || null,
    phoneE164: normalizedPhone,
    serviceType: input.serviceType,
    posOrderId: createdOrder.id,
    totalCents: finalOrderTax.amountTotalCents,
    visitedAt: now,
  });

  const { rawToken, tokenHash } = generatePublicTrackingToken();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  await tx.publicOrderTrackingToken.create({
    data: {
      id: createId(),
      organizationId: scope.organizationId,
      locationId: scope.locationId,
      posOrderId: createdOrder.id,
      tokenHash,
      expiresAt,
    },
  });

  const eventPayload = {
    orderId: createdOrder.id,
    orderNumber: createdOrder.orderNumber,
    dailyFolio: createdOrder.dailyFolio,
    serviceType: input.serviceType,
    source: "STOREFRONT",
    totalCents: finalOrderTax.amountTotalCents,
    hasAllergy,
  };

  await Promise.all([
    tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        channel: "kds",
        eventType: "STOREFRONT_ORDER_CREATED",
        entityId: createdOrder.id,
        payloadJson: eventPayload,
      },
    }),
    tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        channel: "pos",
        eventType: "STOREFRONT_ORDER_CREATED",
        entityId: createdOrder.id,
        payloadJson: eventPayload,
      },
    }),
    tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        action: "storefront.order_created",
        entityType: "PosOrder",
        entityId: createdOrder.id,
        metadata: {
          orderNumber: createdOrder.orderNumber,
          serviceType: input.serviceType,
          totalCents: finalOrderTax.amountTotalCents,
          discountCents,
          deliveryFeeCents,
          couponCode: appliedCouponCode,
        },
      },
    }),
  ]);

  return {
    orderNumber: createdOrder.orderNumber,
    trackingToken: rawToken,
    redirectUrl: `/r/${input.slug}/pedido/${rawToken}`,
  };
}
