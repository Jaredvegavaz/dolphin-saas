import type { Cfdi40Payload, CfdiConcepto, CfdiTaxLine } from "@dolphin/domain";
import type {
  SelfInvoiceOrderPreviewDto,
  SelfInvoicePreviewItemDto,
} from "../components/self-invoice/types";
import type { FiscalReceiverInput } from "../schemas/self-invoice";

export interface OrderLineForCfdi {
  productNameSnapshot: string;
  qty: number;
  unitPriceCents: number;
  subtotalExclCents: number;
  taxCents: number;
  subtotalInclCents: number;
  kdsItemStatus: string;
  taxSnapshotJson: unknown;
  satClaveProdServ?: string | null;
  satClaveUnidad?: string | null;
}

export interface OrderForCfdi {
  ticketCode: string;
  orderNumber: string;
  organizationName: string;
  branchName: string;
  paidAt: Date | null;
  createdAt: Date;
  expiresAt: Date;
  subtotalExclCents: number;
  taxCents: number;
  tipCents: number;
  roundingDiffCents: number;
  totalCents: number;
  formaPagoCode: string;
  lines: OrderLineForCfdi[];
}

export interface FiscalEmitterConfig {
  rfc: string;
  legalName: string;
  regimenFiscal: string;
  expeditionZip: string;
  serie: string;
  folio: string;
}

function normalizeSatProdServ(raw?: string | null): string {
  const cleaned = (raw ?? "").trim();
  return /^\d{8}$/.test(cleaned) ? cleaned : "90101501";
}

function normalizeSatUnidad(raw?: string | null): string {
  const cleaned = (raw ?? "").trim().toUpperCase();
  return cleaned.length > 0 ? cleaned : "E48";
}

function parseSnapshotTaxEntries(
  raw: unknown,
): Array<{ code: string; rateBps: number; amountCents?: number }> {
  if (!Array.isArray(raw)) return [];
  const entries: Array<{ code: string; rateBps: number; amountCents?: number }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const rateBps =
      typeof obj.rateBps === "number" && Number.isFinite(obj.rateBps)
        ? Math.max(0, Math.round(obj.rateBps))
        : 0;
    const code = typeof obj.code === "string" ? obj.code : "IVA";
    const amountCents =
      typeof obj.amountCents === "number" && Number.isSafeInteger(obj.amountCents)
        ? obj.amountCents
        : undefined;
    entries.push({ code, rateBps, amountCents });
  }
  return entries;
}

function buildTaxesForLine(
  baseCents: number,
  taxCents: number,
  taxSnapshotJson: unknown,
): CfdiTaxLine[] | undefined {
  if (taxCents <= 0) {
    return undefined;
  }

  const entries = parseSnapshotTaxEntries(taxSnapshotJson);
  const positiveWithAmounts = entries.filter(
    (e): e is { code: string; rateBps: number; amountCents: number } =>
      e.amountCents !== undefined && e.amountCents > 0,
  );
  const sumSnapshot = positiveWithAmounts.reduce(
    (acc, entry) => acc + entry.amountCents,
    0,
  );

  if (positiveWithAmounts.length > 0 && sumSnapshot === taxCents) {
    return positiveWithAmounts.map((entry) => ({
      impuesto: entry.code.toUpperCase().includes("IEPS") ? "003" : "002",
      tipoFactor: "Tasa",
      rateBps: entry.rateBps,
      baseCents,
      importeCents: entry.amountCents,
    }));
  }

  const fallbackRateBps =
    entries[0]?.rateBps && entries[0].rateBps > 0 ? entries[0].rateBps : 1600;
  return [
    {
      impuesto: "002",
      tipoFactor: "Tasa",
      rateBps: fallbackRateBps,
      baseCents,
      importeCents: taxCents,
    },
  ];
}

function toPreviewItems(order: OrderForCfdi): SelfInvoicePreviewItemDto[] {
  return order.lines
    .filter(
      (line) =>
        line.kdsItemStatus !== "CANCELLED" &&
        line.qty > 0 &&
        (line.subtotalExclCents > 0 || line.taxCents > 0),
    )
    .map((line) => ({
      description: line.productNameSnapshot,
      quantity: line.qty,
      unitPriceCents: line.unitPriceCents,
      subtotalExclCents: line.subtotalExclCents,
      taxCents: line.taxCents,
      subtotalInclCents: line.subtotalInclCents,
    }));
}

/**
 * Serializes ONLY public-safe order summary fields for Step 1 response.
 */
export function serializeSafeOrderPreview(
  order: OrderForCfdi,
): SelfInvoiceOrderPreviewDto {
  return {
    ticketCode: order.ticketCode,
    orderNumber: order.orderNumber,
    organizationName: order.organizationName,
    branchName: order.branchName,
    paidAtIso: (order.paidAt ?? order.createdAt).toISOString(),
    expiresAtIso: order.expiresAt.toISOString(),
    formaPagoCode: order.formaPagoCode,
    subtotalExclCents: order.subtotalExclCents,
    taxCents: order.taxCents,
    tipCents: order.tipCents,
    totalCents: order.totalCents,
    items: toPreviewItems(order),
  };
}

/**
 * Builds an Annex 20-compliant CFDI 4.0 payload for a paid POS order and receiver fiscal profile.
 */
export function buildSelfInvoiceCfdiPayload(params: {
  emitter: FiscalEmitterConfig;
  order: OrderForCfdi;
  receiver: FiscalReceiverInput;
  fechaIso?: string;
}): Cfdi40Payload {
  const { emitter, order, receiver } = params;
  const activeLines = order.lines.filter(
    (line) =>
      line.kdsItemStatus !== "CANCELLED" &&
      line.qty > 0 &&
      (line.subtotalExclCents > 0 || line.taxCents > 0),
  );

  const conceptos: CfdiConcepto[] = activeLines.map((line) => {
    const taxes = buildTaxesForLine(
      line.subtotalExclCents,
      line.taxCents,
      line.taxSnapshotJson,
    );
    const unitExclCents = Math.max(
      0,
      Math.round(line.subtotalExclCents / line.qty),
    );
    return {
      claveProdServ: normalizeSatProdServ(line.satClaveProdServ),
      cantidad: line.qty,
      claveUnidad: normalizeSatUnidad(line.satClaveUnidad),
      unidad: "Servicio",
      descripcion: line.productNameSnapshot.trim(),
      valorUnitarioCents: unitExclCents,
      importeCents: line.subtotalExclCents,
      descuentoCents: 0,
      objetoImp: taxes ? "02" : "01",
      ...(taxes ? { impuestos: taxes } : {}),
    };
  });

  if (conceptos.length === 0 && (order.subtotalExclCents > 0 || order.taxCents > 0)) {
    const fallbackTaxes = buildTaxesForLine(
      order.subtotalExclCents,
      order.taxCents,
      [],
    );
    conceptos.push({
      claveProdServ: "90101501",
      cantidad: 1,
      claveUnidad: "E48",
      unidad: "Servicio",
      descripcion: `Consumo en restaurante (${order.orderNumber})`,
      valorUnitarioCents: order.subtotalExclCents,
      importeCents: order.subtotalExclCents,
      descuentoCents: 0,
      objetoImp: fallbackTaxes ? "02" : "01",
      ...(fallbackTaxes ? { impuestos: fallbackTaxes } : {}),
    });
  }

  if (order.tipCents > 0) {
    conceptos.push({
      claveProdServ: "90101501",
      cantidad: 1,
      claveUnidad: "ACT",
      unidad: "Actividad",
      descripcion: "Propina por servicio",
      valorUnitarioCents: order.tipCents,
      importeCents: order.tipCents,
      descuentoCents: 0,
      objetoImp: "01",
    });
  }

  if (order.roundingDiffCents > 0) {
    conceptos.push({
      claveProdServ: "90101501",
      cantidad: 1,
      claveUnidad: "ACT",
      unidad: "Actividad",
      descripcion: "Ajuste por redondeo",
      valorUnitarioCents: order.roundingDiffCents,
      importeCents: order.roundingDiffCents,
      descuentoCents: 0,
      objetoImp: "01",
    });
  }

  const subtotalCents = conceptos.reduce((acc, c) => acc + c.importeCents, 0);
  const totalImpuestosTrasladadosCents = conceptos.reduce(
    (acc, c) =>
      acc + (c.impuestos?.reduce((tAcc, t) => tAcc + t.importeCents, 0) ?? 0),
    0,
  );
  const totalCents = subtotalCents + totalImpuestosTrasladadosCents;
  const formaPago =
    order.formaPagoCode && order.formaPagoCode !== "99"
      ? order.formaPagoCode
      : "01";

  return {
    version: "4.0",
    serie: emitter.serie.trim() || "A",
    folio: emitter.folio.trim(),
    fecha: params.fechaIso ?? new Date().toISOString().slice(0, 19),
    tipoDeComprobante: "I",
    moneda: "MXN",
    lugarExpedicion: emitter.expeditionZip.trim(),
    exportacion: "01",
    metodoPago: "PUE",
    formaPago,
    emisor: {
      rfc: emitter.rfc.trim().toUpperCase(),
      nombre: emitter.legalName.trim().toUpperCase(),
      regimenFiscal: emitter.regimenFiscal.trim(),
    },
    receptor: {
      rfc: receiver.rfc.trim().toUpperCase(),
      nombre: receiver.legalName.trim().toUpperCase(),
      domicilioFiscalReceptor: receiver.fiscalZip.trim(),
      regimenFiscalReceptor: receiver.regimenFiscal.trim(),
      usoCfdi: receiver.usoCfdi.trim(),
    },
    conceptos,
    subtotalCents,
    descuentoCents: 0,
    totalImpuestosTrasladadosCents,
    totalCents,
  };
}
