import { createId, type TenantTxClient } from "@dolphin/db";
import {
  bufferToBase64,
  buildCustomerReceipt,
  buildKitchenTicket,
  generateEscPosBuffer,
  type CustomerPaymentReceipt,
  type CustomerReceiptItem,
  type KitchenTicketItem,
  type PaperInput,
  type ReceiptTaxLine,
} from "@dolphin/printing";
import { isCfdiAvailable } from "@/lib/cfdi-availability";
import type { PosOrderDetailDto } from "@/components/pos/types";
import type { TenantSessionContext } from "@/lib/session";

export function mapPrintingPaper(paperSize?: "MM_80" | "MM_58" | null): PaperInput {
  return paperSize === "MM_58" ? "58mm" : "80mm";
}

export async function enqueueKitchenDeltaPrintJob(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    orderId: string;
    dailyFolio: number;
    serviceType: string;
    tableName: string | null;
    courseName: string | null;
    roundNumber: number;
    allergyAlerts: string[];
    orderKitchenNote: string | null;
    stationName: string | null;
    printerId: string | null;
    paperSize?: "MM_80" | "MM_58" | null;
    ticketKind: "PREP" | "DELTA" | "RECALL" | "CANCELLATION";
    items: KitchenTicketItem[];
  },
): Promise<void> {
  const formatted = buildKitchenTicket(
    {
      businessName: ctx.organization.name,
      stationName: params.stationName,
      courseName: params.courseName,
      ticketKind: params.ticketKind,
      folio: params.dailyFolio,
      roundNumber: params.roundNumber,
      tableNumber: params.tableName,
      orderType:
        params.serviceType === "TAKEOUT"
          ? "PICKUP"
          : params.serviceType === "DELIVERY"
            ? "DELIVERY"
            : "DINE_IN",
      waiterName: ctx.operator?.fullName ?? ctx.user.name,
      createdAt: new Date(),
      timeZone: ctx.location.timezone,
      allergyAlerts: params.allergyAlerts,
      notes: params.orderKitchenNote,
      items: params.items,
    },
    mapPrintingPaper(params.paperSize),
  );

  const escpos = generateEscPosBuffer({
    text: formatted.text,
    cut: true,
    openCashDrawer: false,
  });

  await tx.printJob.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      printerId: params.printerId,
      orderId: params.orderId,
      jobType: "KITCHEN_DELTA",
      status: "PENDING",
      payloadText: formatted.text,
      escposBase64: bufferToBase64(escpos),
    },
  });
}

export function buildCustomerReceiptTextFromOrder(
  ctx: TenantSessionContext,
  order: PosOrderDetailDto,
  options?: {
    isPreBill?: boolean;
    tipPresetBps?: readonly number[];
    paperSize?: "MM_80" | "MM_58" | null;
    cashTenderedByPaymentId?: ReadonlyMap<string, { tenderedCents: number; changeCents: number }>;
  },
) {
  const receiptItems: CustomerReceiptItem[] = order.lines
    .filter((l) => l.qty !== 0)
    .map((line) => ({
      quantity: line.qty,
      name: line.productNameSnapshot,
      unitPriceCents: line.unitPriceCents + line.modifierExtraCents,
      totalPriceCents: line.subtotalInclCents,
      selectedModifiers: line.modifiers.map((m) => ({
        name: m.customText ? `${m.name} (${m.customText})` : m.name,
        priceExtraCents: m.priceExtraCents,
      })),
      notes: line.customerNote,
    }));

  const taxMap = new Map<string, number>();
  for (const line of order.lines) {
    if (line.taxCents === 0) continue;
    const snap = line.taxBreakdown[0];
    const label = snap?.code ?? snap?.name ?? "Impuestos";
    taxMap.set(label, (taxMap.get(label) ?? 0) + line.taxCents);
  }
  const taxBreakdown: ReceiptTaxLine[] =
    taxMap.size > 0
      ? Array.from(taxMap.entries()).map(([label, amountCents]) => ({ label, amountCents }))
      : order.taxCents !== 0
        ? [{ label: "IVA", amountCents: order.taxCents }]
        : [];

  const payments: CustomerPaymentReceipt[] = order.payments
    .filter((p) => p.status === "DONE" && !p.isChange)
    .map((p) => {
      const cashInfo = options?.cashTenderedByPaymentId?.get(p.id);
      return {
        methodLabel: p.paymentMethodName,
        amountCents: p.amountCents,
        tipCents: p.tipCents,
        amountReceivedCents: cashInfo?.tenderedCents ?? null,
        changeGivenCents:
          cashInfo?.changeCents ??
          (order.changeCents > 0 && p.bucket === "CASH" ? order.changeCents : null),
      };
    });

  const billTotalCents = order.totalCents - order.tipCents;

  return buildCustomerReceipt(
    {
      businessName: ctx.organization.name,
      rfc: ctx.organization.rfc,
      address: ctx.location.address,
      folio: order.dailyFolio,
      orderNumber: order.orderNumber,
      tableNumber: order.tableName,
      customerName: order.customerName,
      orderType:
        order.serviceType === "TAKEOUT"
          ? "PICKUP"
          : order.serviceType === "DELIVERY"
            ? "DELIVERY"
            : "DINE_IN",
      createdAt: order.createdAtIso,
      timeZone: ctx.location.timezone,
      isPreBill: options?.isPreBill ?? false,
      tipPresetBps: options?.tipPresetBps ?? [1000, 1500, 2000],
      items: receiptItems,
      subtotalCents: order.subtotalExclCents,
      discountCents: order.discountCents,
      roundingDiffCents: order.roundingDiffCents,
      taxBreakdown,
      totalCents: billTotalCents,
      payments: options?.isPreBill ? [] : payments,
      cfdiSelfInvoice:
        !isCfdiAvailable() || options?.isPreBill || order.state === "DRAFT"
          ? null
          : {
              ticketCode: order.ticketCode,
              orderNumber: order.orderNumber,
              instructions: "Solicita tu factura usando tu codigo de ticket",
            },
    },
    mapPrintingPaper(options?.paperSize),
  );
}

export async function enqueueOrderReceiptPrintJob(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  order: PosOrderDetailDto,
  jobType: "PRE_BILL" | "CUSTOMER_RECEIPT",
  options?: {
    openCashDrawer?: boolean;
    tipPresetBps?: readonly number[];
    cashTenderedByPaymentId?: ReadonlyMap<string, { tenderedCents: number; changeCents: number }>;
  },
): Promise<string> {
  const receiptPrinter = await tx.kitchenPrinter.findFirst({
    where: { locationId: ctx.location.id, useType: "RECEIPT", isActive: true },
    orderBy: { createdAt: "asc" },
  });

  const formatted = buildCustomerReceiptTextFromOrder(ctx, order, {
    isPreBill: jobType === "PRE_BILL",
    tipPresetBps: options?.tipPresetBps,
    paperSize: receiptPrinter?.paperSize,
    cashTenderedByPaymentId: options?.cashTenderedByPaymentId,
  });

  const escpos = generateEscPosBuffer({
    text: formatted.text,
    cut: true,
    openCashDrawer: Boolean(
      options?.openCashDrawer && receiptPrinter?.openCashDrawer !== false,
    ),
    qrCodePayload: formatted.qrCodePayload,
  });

  await tx.printJob.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      printerId: receiptPrinter?.id ?? null,
      orderId: order.id,
      jobType,
      status: "PENDING",
      payloadText: formatted.text,
      escposBase64: bufferToBase64(escpos),
    },
  });

  return formatted.text;
}
