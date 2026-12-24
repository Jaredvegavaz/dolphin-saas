import { createId, Prisma, type TaxZone, type TenantTxClient } from "@dolphin/db";
import {
  calculateNextOrderNumber,
  computeOrderTaxes,
  getDailyOrderNumberDateRange,
  resolveFiscalPositionTaxes,
  type FiscalPosition as DomainFiscalPosition,
  type TaxableOrderLineInput,
  type TaxDefinition,
} from "@dolphin/domain";
import {
  bufferToBase64,
  buildKitchenTicket,
  generateEscPosBuffer,
  type KitchenTicketItem,
} from "@dolphin/printing";
import { lockBranchFolios } from "@/lib/order-locks";
import { mapDbTaxToDefinition } from "./pos-pricing-engine";

export interface BranchPricingScope {
  organizationId: string;
  locationId: string;
  organizationName: string;
  locationSlug: string;
  timezone: string;
  taxZone: TaxZone;
}

export async function allocateBranchDailyOrderMeta(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  activeSessionOpenedAt: Date | null,
): Promise<{ dailyFolio: number; orderNumber: string; ticketCode: string }> {
  const now = new Date();
  const range = getDailyOrderNumberDateRange(
    scope.timezone,
    activeSessionOpenedAt,
    now,
  );
  await lockBranchFolios(tx, scope.locationId);
  const lastOrder = await tx.posOrder.findFirst({
    where: {
      locationId: scope.locationId,
      createdAt: { gte: range.start, lte: range.end },
    },
    orderBy: { dailyFolio: "desc" },
    select: { dailyFolio: true },
  });

  const dailyFolio = calculateNextOrderNumber(lastOrder?.dailyFolio ?? null);
  const slugPrefix =
    scope.locationSlug
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() || "POS";
  const year = new Intl.DateTimeFormat("en-CA", {
    timeZone: scope.timezone,
    year: "numeric",
  }).format(now);
  const suffix = createId().slice(-4).toUpperCase();
  return {
    dailyFolio,
    orderNumber: `${slugPrefix}-${year}-${String(dailyFolio).padStart(4, "0")}-${suffix}`,
    ticketCode: `${slugPrefix}${String(dailyFolio).padStart(3, "0")}${suffix.slice(0, 2)}`,
  };
}

export async function recalculateBranchOrderTaxes(
  tx: TenantTxClient,
  params: {
    orderId: string;
    taxCatalog: ReadonlyMap<string, TaxDefinition>;
    fiscalPosition: DomainFiscalPosition | null;
    tipCents: number;
    roundingDiffCents: number;
  },
): Promise<{
  subtotalExclCents: number;
  taxCents: number;
  totalCents: number;
}> {
  const allLines = await tx.posOrderLine.findMany({
    where: { orderId: params.orderId },
    orderBy: { createdAt: "asc" },
    include: {
      menuItem: {
        select: {
          itemType: true,
          taxes: { include: { tax: true } },
        },
      },
    },
  });

  const taxInputs: TaxableOrderLineInput[] = [];
  const effById = new Map<string, TaxDefinition[]>();

  for (const l of allLines) {
    const isZeroComboParent =
      l.unitPriceCents === 0 &&
      l.modifierExtraCents === 0 &&
      l.menuItem.itemType === "COMBO";
    const rawTaxes = isZeroComboParent
      ? []
      : l.menuItem.taxes
          .filter((mt) => mt.tax.isActive)
          .map((mt) => mapDbTaxToDefinition(mt.tax));

    const effectiveUnit = l.unitPriceCents + l.modifierExtraCents;
    const { effectiveTaxes, adjustedUnitPriceCents } =
      resolveFiscalPositionTaxes({
        taxes: rawTaxes,
        fiscalPosition: params.fiscalPosition,
        taxCatalog: params.taxCatalog,
        unitPriceCents: effectiveUnit,
        preserveIncludedPrice: true,
      });

    effById.set(l.id, effectiveTaxes);
    taxInputs.push({
      lineId: l.id,
      unitPriceCents: adjustedUnitPriceCents,
      qty: Number(l.qty),
      discountBps: l.discountBps,
      taxes: effectiveTaxes,
    });
  }

  const computed = computeOrderTaxes(taxInputs);
  const computedMap = new Map(computed.lines.map((l) => [l.lineId, l]));

  for (const l of allLines) {
    const row = computedMap.get(l.id);
    if (!row) continue;
    const effTaxes = effById.get(l.id) ?? [];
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

    await tx.posOrderLine.update({
      where: { id: l.id },
      data: {
        subtotalExclCents: row.subtotalExclCents,
        taxCents: row.taxCents,
        subtotalInclCents: row.subtotalInclCents,
        taxSnapshotJson: taxSnapshot as Prisma.InputJsonValue,
      },
    });
  }

  return {
    subtotalExclCents: computed.amountSubtotalCents,
    taxCents: computed.amountTaxCents,
    totalCents:
      computed.amountTotalCents + params.tipCents + params.roundingDiffCents,
  };
}

export async function dispatchSelfOrderKitchenTickets(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  params: {
    orderId: string;
    dailyFolio: number;
    serviceType: "DINE_IN" | "TAKEOUT" | "DELIVERY";
    tableName: string | null;
    roundNumber: number;
    waiterLabel: string;
    orderKitchenNote: string | null;
    prepUuid: string;
    lines: Array<{
      orderLineId: string;
      categoryId: string | null;
      productNameSnapshot: string;
      deltaQty: number;
      modifiersText: string | null;
      note: string | null;
      hasMedicalAllergyWarning: boolean;
    }>;
  },
): Promise<void> {
  if (params.lines.length === 0) return;

  const prepPrinters = await tx.kitchenPrinter.findMany({
    where: {
      locationId: scope.locationId,
      useType: "PREPARATION",
      isActive: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const allergyAlerts = params.lines
    .filter((l) => l.hasMedicalAllergyWarning && l.deltaQty > 0)
    .map((l) => `${l.productNameSnapshot}: revisar alérgenos`);

  const grouped = new Map<
    string,
    {
      printerId: string | null;
      stationName: string;
      paperSize: "MM_80" | "MM_58";
      items: typeof params.lines;
    }
  >();

  for (const line of params.lines) {
    const printer =
      (line.categoryId
        ? prepPrinters.find((p) => p.routedCategoryIds.includes(line.categoryId!))
        : undefined) ?? prepPrinters[0];
    const key = printer?.id ?? "__default__";
    const bucket = grouped.get(key) ?? {
      printerId: printer?.id ?? null,
      stationName: printer?.name ?? "Cocina",
      paperSize: printer?.paperSize ?? "MM_80",
      items: [],
    };
    bucket.items.push(line);
    grouped.set(key, bucket);
  }

  let isFirstStation = true;
  for (const group of grouped.values()) {
    const prepOrder = await tx.prepOrder.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        orderId: params.orderId,
        uuid: isFirstStation ? params.prepUuid : createId(),
        stationName: group.stationName,
        sentByEmployeeId: null,
      },
    });
    isFirstStation = false;

    for (const item of group.items) {
      await tx.prepLine.create({
        data: {
          id: createId(),
          organizationId: scope.organizationId,
          prepOrderId: prepOrder.id,
          orderLineId: item.orderLineId,
          uuid: createId(),
          productNameSnapshot: item.productNameSnapshot,
          deltaQty: item.deltaQty,
          modifiersText: item.modifiersText,
          note: item.note,
          isCancellation: false,
        },
      });
    }

    const ticketItems: KitchenTicketItem[] = group.items.map((item) => ({
      quantity: Math.abs(item.deltaQty),
      name: item.productNameSnapshot,
      action: "ADD",
      selectedModifiers: item.modifiersText
        ? item.modifiersText.split(", ").map((name) => ({ name }))
        : undefined,
      notes: item.note,
    }));

    const formatted = buildKitchenTicket(
      {
        businessName: scope.organizationName,
        stationName: group.stationName,
        courseName: null,
        ticketKind: params.roundNumber === 1 ? "PREP" : "DELTA",
        folio: params.dailyFolio,
        roundNumber: params.roundNumber,
        tableNumber: params.tableName,
        orderType:
          params.serviceType === "TAKEOUT"
            ? "PICKUP"
            : params.serviceType === "DELIVERY"
              ? "DELIVERY"
              : "DINE_IN",
        waiterName: params.waiterLabel,
        createdAt: new Date(),
        timeZone: scope.timezone,
        allergyAlerts,
        notes: params.orderKitchenNote,
        items: ticketItems,
      },
      group.paperSize === "MM_58" ? "58mm" : "80mm",
    );

    const escpos = generateEscPosBuffer({
      text: formatted.text,
      cut: true,
      openCashDrawer: false,
    });

    await tx.printJob.create({
      data: {
        id: createId(),
        organizationId: scope.organizationId,
        locationId: scope.locationId,
        printerId: group.printerId,
        orderId: params.orderId,
        jobType: "KITCHEN_DELTA",
        status: "PENDING",
        payloadText: formatted.text,
        escposBase64: bufferToBase64(escpos),
      },
    });
  }
}
