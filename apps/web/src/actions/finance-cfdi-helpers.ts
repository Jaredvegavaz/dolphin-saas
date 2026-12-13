import type { FiscalConfig } from "@dolphin/db";
import {
  GENERIC_PUBLIC_RFC,
  type Cfdi40Payload,
  type CfdiConcepto,
} from "@dolphin/domain";
import type { StampGlobalCfdiInput } from "@/schemas/finance";

export interface EligibleOrderForGlobalPayload {
  id: string;
  orderNumber: string;
  ticketCode: string;
  subtotalExclCents: number;
  taxCents: number;
  payments: Array<{
    amountCents: number;
    paymentMethod: { satFormaPagoCode: string };
  }>;
}

export function pickPredominantFormaPago(
  orders: readonly EligibleOrderForGlobalPayload[],
): string {
  const totalsByCode = new Map<string, number>();
  for (const order of orders) {
    for (const p of order.payments) {
      const code = p.paymentMethod.satFormaPagoCode.trim();
      if (!code || code === "99") continue;
      totalsByCode.set(
        code,
        (totalsByCode.get(code) ?? 0) + Math.max(0, p.amountCents),
      );
    }
  }
  let bestCode = "01";
  let bestAmount = -1;
  for (const [code, amount] of totalsByCode) {
    if (amount > bestAmount) {
      bestAmount = amount;
      bestCode = code;
    }
  }
  return bestCode;
}

export function buildGlobalCfdiPayload(params: {
  fiscalConfig: FiscalConfig;
  serie: string;
  folioNumber: string;
  taxZone: "GENERAL_16" | "BORDER_8";
  globalInfo: StampGlobalCfdiInput;
  orders: readonly EligibleOrderForGlobalPayload[];
}): {
  payload: Cfdi40Payload;
  formaPago: string;
  subtotalCents: number;
  totalTaxesCents: number;
  totalCents: number;
} {
  const { fiscalConfig, serie, folioNumber, taxZone, globalInfo, orders } = params;
  const rateBps = taxZone === "BORDER_8" ? 800 : 1600;
  const formaPago = pickPredominantFormaPago(orders);

  let subtotalCents = 0;
  let totalTaxesCents = 0;

  const conceptos: CfdiConcepto[] = orders.map((order) => {
    const base = Math.max(0, order.subtotalExclCents);
    const tax = Math.max(0, order.taxCents);
    subtotalCents += base;
    totalTaxesCents += tax;

    return {
      claveProdServ: "01010101",
      noIdentificacion: order.ticketCode || order.orderNumber,
      cantidad: 1,
      claveUnidad: "ACT",
      descripcion: "Venta",
      valorUnitarioCents: base,
      importeCents: base,
      descuentoCents: 0,
      objetoImp: tax > 0 ? "02" : "01",
      ...(tax > 0
        ? {
            impuestos: [
              {
                impuesto: "002" as const,
                tipoFactor: "Tasa" as const,
                rateBps,
                baseCents: base,
                importeCents: tax,
              },
            ],
          }
        : {}),
    };
  });

  const totalCents = subtotalCents + totalTaxesCents;

  return {
    formaPago,
    subtotalCents,
    totalTaxesCents,
    totalCents,
    payload: {
      version: "4.0",
      serie,
      folio: folioNumber,
      tipoDeComprobante: "I",
      moneda: "MXN",
      lugarExpedicion: fiscalConfig.expeditionZip,
      exportacion: "01",
      metodoPago: "PUE",
      formaPago,
      emisor: {
        rfc: fiscalConfig.rfc,
        nombre: fiscalConfig.legalName,
        regimenFiscal: fiscalConfig.regimenFiscal,
      },
      receptor: {
        rfc: GENERIC_PUBLIC_RFC,
        nombre: "PUBLICO EN GENERAL",
        domicilioFiscalReceptor: fiscalConfig.expeditionZip,
        regimenFiscalReceptor: "616",
        usoCfdi: "S01",
      },
      informacionGlobal: {
        periodicidad: globalInfo.periodicidad,
        meses: globalInfo.meses,
        anio: globalInfo.anio,
      },
      conceptos,
      subtotalCents,
      descuentoCents: 0,
      totalImpuestosTrasladadosCents: totalTaxesCents,
      totalCents,
    },
  };
}
