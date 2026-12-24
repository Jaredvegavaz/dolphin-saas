import {
  createId,
  Prisma,
  type TenantTxClient,
} from "@dolphin/db";
import {
  calculateNextOrderNumber,
  computeOrderTaxes,
  getDailyOrderNumberDateRange,
  hasMedicalAllergy,
  type TaxableOrderLineInput,
  type TaxDefinition,
} from "@dolphin/domain";
import { lockBranchFolios } from "@/lib/order-locks";
import {
  buildDeliveryOrderUuid,
  type DeliveryWebhookPayload,
} from "@/schemas/crm";
import { dispatchDeliveryOrderToKitchen } from "./kitchen-dispatch";

export interface DeliveryStorefrontTarget {
  organizationId: string;
  locationId: string;
  organizationName: string;
  locationSlug: string;
  locationTimezone: string;
}

export interface DeliveryWebhookOrderSummary {
  id: string;
  orderNumber: string;
  ticketCode: string;
  dailyFolio: number;
  totalCents: number;
  state: string;
}

export type DeliveryIngestResult =
  | {
      ok: true;
      idempotent: boolean;
      order: DeliveryWebhookOrderSummary;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

function mapTaxDefinition(tax: {
  id: string;
  name: string;
  receiptLabel: string;
  taxCategory: "IVA" | "IEPS" | "ISH" | "OTHER";
  rateBps: number;
  priceInclude: boolean;
  includeBaseAmount: boolean;
  isBaseAffected: boolean;
  sequence: number;
}): TaxDefinition {
  return {
    id: tax.id,
    name: tax.name,
    receiptLabel: tax.receiptLabel,
    taxCategory: tax.taxCategory,
    amountType: "PERCENT",
    rateBps: tax.rateBps,
    fixedCents: 0,
    priceInclude: tax.priceInclude,
    includeBaseAmount: tax.includeBaseAmount,
    isBaseAffected: tax.isBaseAffected,
    sequence: tax.sequence,
    isExempt: false,
  };
}

export async function ingestDeliveryWebhookOrder(
  tx: TenantTxClient,
  target: DeliveryStorefrontTarget,
  payload: DeliveryWebhookPayload,
): Promise<DeliveryIngestResult> {
  const orderUuid = buildDeliveryOrderUuid(
    payload.platform,
    payload.externalOrderId,
  );

  const existing = await tx.posOrder.findFirst({
    where: { uuid: orderUuid },
    select: {
      id: true,
      orderNumber: true,
      ticketCode: true,
      dailyFolio: true,
      totalCents: true,
      state: true,
    },
  });

  if (existing) {
    return { ok: true, idempotent: true, order: existing };
  }

  const [terminal, activeSession, menuItems, prepPrinters, prepaidMethod] =
    await Promise.all([
      tx.posTerminalConfig.findFirst({
        where: { locationId: target.locationId, isActive: true },
        orderBy: { createdAt: "asc" },
      }),
      tx.posSession.findFirst({
        where: { locationId: target.locationId, state: "OPENED" },
        orderBy: { openedAt: "desc" },
      }),
      tx.menuItem.findMany({
        where: {
          isActive: true,
          OR: [{ locationId: null }, { locationId: target.locationId }],
        },
        include: {
          taxes: { include: { tax: true } },
          variants: { where: { isActive: true } },
        },
        orderBy: [{ isFavorite: "desc" }, { sequence: "asc" }, { createdAt: "asc" }],
      }),
      tx.kitchenPrinter.findMany({
        where: {
          locationId: target.locationId,
          useType: "PREPARATION",
          isActive: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      payload.isPrepaid
        ? tx.paymentMethodConfig.findFirst({
            where: {
              locationId: target.locationId,
              bucket: "DELIVERY_PLATFORM_PREPAID",
              isActive: true,
            },
            orderBy: { sequence: "asc" },
          })
        : Promise.resolve(null),
    ]);

  if (menuItems.length === 0) {
    return {
      ok: false,
      status: 422,
      error: "La sucursal no tiene platillos activos en el catálogo",
    };
  }

  const fallbackItem = menuItems[0]!;
  const bySku = new Map<string, (typeof menuItems)[number]>();
  const byName = new Map<string, (typeof menuItems)[number]>();
  const variantBySku = new Map<
    string,
    { item: (typeof menuItems)[number]; variantId: string }
  >();

  for (const item of menuItems) {
    if (item.sku) bySku.set(item.sku.trim().toLowerCase(), item);
    byName.set(item.name.trim().toLowerCase(), item);
    for (const v of item.variants) {
      if (v.sku) {
        variantBySku.set(v.sku.trim().toLowerCase(), { item, variantId: v.id });
      }
    }
  }

  const resolvedLines = payload.items.map((item, idx) => {
    const key = item.skuOrName.trim().toLowerCase();
    const variantHit = variantBySku.get(key);
    const exactItem =
      bySku.get(key) ??
      variantHit?.item ??
      byName.get(key) ??
      menuItems.find((m) => m.name.toLowerCase().includes(key));

    const matchedItem = exactItem ?? fallbackItem;
    const isMatched = Boolean(exactItem);
    const taxes = isMatched
      ? matchedItem.taxes
          .filter((mt) => mt.tax.isActive)
          .map((mt) => mapTaxDefinition(mt.tax))
      : [];

    const lineId = createId();
    return {
      idx,
      lineId,
      menuItem: matchedItem,
      variantId: variantHit?.variantId ?? null,
      productNameSnapshot: item.skuOrName,
      qty: item.qty,
      unitPriceCents: item.unitPriceCents,
      notes: item.notes ?? null,
      taxes,
    };
  });

  const taxInputs: TaxableOrderLineInput[] = resolvedLines.map((line) => ({
    lineId: line.lineId,
    unitPriceCents: line.unitPriceCents,
    qty: line.qty,
    discountBps: 0,
    taxes: line.taxes,
  }));

  const computed = computeOrderTaxes(taxInputs);
  const computedById = new Map(computed.lines.map((l) => [l.lineId, l]));

  const now = new Date();
  const range = getDailyOrderNumberDateRange(
    target.locationTimezone,
    activeSession?.openedAt ?? null,
    now,
  );
  await lockBranchFolios(tx, target.locationId);
  const lastOrder = await tx.posOrder.findFirst({
    where: {
      locationId: target.locationId,
      createdAt: { gte: range.start, lte: range.end },
    },
    orderBy: { dailyFolio: "desc" },
    select: { dailyFolio: true },
  });
  const dailyFolio = calculateNextOrderNumber(lastOrder?.dailyFolio ?? null);
  const slugPrefix =
    target.locationSlug
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() || "DLV";
  const year = new Intl.DateTimeFormat("en-CA", {
    timeZone: target.locationTimezone,
    year: "numeric",
  }).format(now);
  const suffix = createId().slice(-4).toUpperCase();
  const orderNumber = `${slugPrefix}-${year}-${String(dailyFolio).padStart(4, "0")}-${suffix}`;
  const ticketCode = `${slugPrefix}${String(dailyFolio).padStart(3, "0")}${suffix.slice(0, 2)}`;

  const hasAllergy =
    hasMedicalAllergy(payload.deliveryAddress) ||
    resolvedLines.some(
      (l) => l.menuItem.hasMedicalAllergyWarning || hasMedicalAllergy(l.notes),
    );

  const customerNote = [
    `${payload.platform} #${payload.externalOrderId}`,
    payload.isPrepaid ? "Pagado en app" : "Cobro contra entrega",
    payload.deliveryAddress ? `Dir: ${payload.deliveryAddress}` : null,
  ]
    .filter((v): v is string => Boolean(v))
    .join(" · ");

  const createdOrder = await tx.posOrder.create({
    data: {
      id: createId(),
      organizationId: target.organizationId,
      locationId: target.locationId,
      uuid: orderUuid,
      sessionId: activeSession?.id ?? null,
      terminalConfigId: terminal?.id ?? null,
      orderNumber,
      dailyFolio,
      ticketCode,
      state: payload.isPrepaid ? "PAID" : "DRAFT",
      serviceType: "DELIVERY",
      source: "DELIVERY_APP",
      customerName: payload.customerName,
      customerPhone: payload.customerPhone ?? null,
      customerNote,
      kitchenNote: payload.deliveryAddress
        ? `${payload.platform} · ${payload.deliveryAddress}`
        : payload.platform,
      hasAllergy,
      subtotalExclCents: computed.amountSubtotalCents,
      taxCents: computed.amountTaxCents,
      discountCents: 0,
      tipCents: 0,
      roundingDiffCents: 0,
      totalCents: computed.amountTotalCents,
      paidCents: payload.isPrepaid ? computed.amountTotalCents : 0,
      paidAt: payload.isPrepaid ? now : null,
      kdsStatus: "PENDING",
    },
  });

  if (payload.isPrepaid && prepaidMethod && computed.amountTotalCents > 0) {
    await tx.orderPayment.create({
      data: {
        id: createId(),
        organizationId: target.organizationId,
        locationId: target.locationId,
        orderId: createdOrder.id,
        sessionId: activeSession?.id ?? null,
        paymentMethodId: prepaidMethod.id,
        uuid: `${orderUuid}:payment`,
        amountCents: computed.amountTotalCents,
        tipCents: 0,
        status: "DONE",
        reference: `${payload.platform}:${payload.externalOrderId}`,
        paidAt: now,
      },
    });
  }

  for (const line of resolvedLines) {
    const res = computedById.get(line.lineId);
    const taxSnapshot = line.taxes.map((t) => ({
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

    await tx.posOrderLine.create({
      data: {
        id: line.lineId,
        organizationId: target.organizationId,
        orderId: createdOrder.id,
        uuid: `${orderUuid}:line:${line.idx}`,
        menuItemId: line.menuItem.id,
        variantId: line.variantId,
        productNameSnapshot: line.productNameSnapshot,
        qty: line.qty,
        unitPriceCents: line.unitPriceCents,
        modifierExtraCents: 0,
        discountBps: 0,
        subtotalExclCents: res?.subtotalExclCents ?? line.unitPriceCents,
        taxCents: res?.taxCents ?? 0,
        subtotalInclCents: res?.subtotalInclCents ?? line.unitPriceCents,
        taxSnapshotJson: taxSnapshot as Prisma.InputJsonValue,
        customerNote: line.notes,
        kitchenNote: line.notes,
        kdsItemStatus: "PENDING",
      },
    });
  }

  await dispatchDeliveryOrderToKitchen(
    tx,
    target,
    payload,
    createdOrder,
    orderUuid,
    resolvedLines.map((line) => ({
      idx: line.idx,
      lineId: line.lineId,
      categoryId: line.menuItem.categoryId,
      productNameSnapshot: line.productNameSnapshot,
      qty: line.qty,
      notes: line.notes,
    })),
    prepPrinters,
    hasAllergy,
    now,
  );

  return {
    ok: true,
    idempotent: false,
    order: {
      id: createdOrder.id,
      orderNumber: createdOrder.orderNumber,
      ticketCode: createdOrder.ticketCode,
      dailyFolio: createdOrder.dailyFolio,
      totalCents: createdOrder.totalCents,
      state: createdOrder.state,
    },
  };
}
