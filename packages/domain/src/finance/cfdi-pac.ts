import Decimal from "decimal.js";
import { Cents, assertCents, assertNonNegativeCents } from "../money/index";
import { Cfdi40Payload, CfdiTaxLine, GENERIC_PUBLIC_RFC } from "./cfdi-catalogs";
import { CfdiValidationError, validateCfdi40Payload, validateMxRfc } from "./cfdi-validator";

export interface FacturamaTaxItem {
  Total: number;
  Name: "IVA" | "IEPS" | "ISR";
  Base: number;
  Rate: number;
  IsRetention: false;
  IsQuota: boolean;
}

export interface FacturamaCfdiItem {
  ProductCode: string;
  IdentificationNumber?: string;
  Description: string;
  UnitCode: string;
  Unit?: string;
  Quantity: number;
  UnitPrice: number;
  Subtotal: number;
  Discount?: number;
  TaxObject: string;
  Taxes?: FacturamaTaxItem[];
  Total: number;
}

export interface FacturamaCfdi40Payload {
  CfdiType: string;
  ExpeditionPlace: string;
  Serie?: string;
  Folio?: string;
  Date?: string;
  Currency: string;
  PaymentForm: string;
  PaymentMethod: string;
  Exportation: string;
  Issuer: {
    Rfc: string;
    Name: string;
    FiscalRegime: string;
  };
  Receiver: {
    Rfc: string;
    Name: string;
    CfdiUse: string;
    FiscalRegime: string;
    TaxZipCode: string;
  };
  GlobalInformation?: {
    Periodicity: string;
    Months: string;
    Year: number;
  };
  Items: FacturamaCfdiItem[];
}

function centsToPesosNumber(cents: Cents): number {
  const safe = assertCents(cents, "cents");
  return new Decimal(safe).div(100).toNumber();
}

const TAX_CODE_TO_NAME: Readonly<Record<CfdiTaxLine["impuesto"], "ISR" | "IVA" | "IEPS">> = {
  "001": "ISR",
  "002": "IVA",
  "003": "IEPS",
};

/**
 * Validates and transforms a domain CFDI 4.0 payload into Facturama REST API JSON format.
 */
export function buildFacturamaCfdiPayload(input: Cfdi40Payload): FacturamaCfdi40Payload {
  const validation = validateCfdi40Payload(input);
  if (!validation.isValid) {
    throw new CfdiValidationError(
      `CFDI 4.0 inválido: ${validation.errors.map((e) => e.message).join("; ")}`,
      validation.errors
    );
  }

  const emisorRfc = input.emisor.rfc.trim().toUpperCase();
  const receptorRfc = input.receptor.rfc.trim().toUpperCase();

  const items: FacturamaCfdiItem[] = input.conceptos.map((c) => {
    const importeCents = assertNonNegativeCents(c.importeCents, "importeCents");
    const descuentoCents = assertNonNegativeCents(c.descuentoCents ?? 0, "descuentoCents");
    const taxLines = c.impuestos ?? [];
    const taxTotalCents = taxLines.reduce((acc, t) => acc + t.importeCents, 0);

    return {
      ProductCode: c.claveProdServ.trim(),
      ...(c.noIdentificacion ? { IdentificationNumber: c.noIdentificacion.trim() } : {}),
      Description: c.descripcion.trim(),
      UnitCode: c.claveUnidad.trim(),
      ...(c.unidad ? { Unit: c.unidad.trim() } : {}),
      Quantity: c.cantidad,
      UnitPrice: centsToPesosNumber(c.valorUnitarioCents),
      Subtotal: centsToPesosNumber(importeCents),
      ...(descuentoCents > 0 ? { Discount: centsToPesosNumber(descuentoCents) } : {}),
      TaxObject: c.objetoImp.trim(),
      ...(taxLines.length > 0
        ? {
            Taxes: taxLines.map((t) => ({
              Total: centsToPesosNumber(t.importeCents),
              Name: TAX_CODE_TO_NAME[t.impuesto],
              Base: centsToPesosNumber(t.baseCents),
              Rate: new Decimal(t.rateBps).div(10000).toNumber(),
              IsRetention: false as const,
              IsQuota: t.tipoFactor === "Cuota",
            })),
          }
        : {}),
      Total: centsToPesosNumber(importeCents - descuentoCents + taxTotalCents),
    };
  });

  return {
    CfdiType: (input.tipoDeComprobante ?? "I").trim(),
    ExpeditionPlace: input.lugarExpedicion.trim(),
    ...(input.serie ? { Serie: input.serie.trim() } : {}),
    ...(input.folio ? { Folio: input.folio.trim() } : {}),
    ...(input.fecha ? { Date: input.fecha.trim() } : {}),
    Currency: (input.moneda ?? "MXN").trim().toUpperCase(),
    PaymentForm: input.formaPago.trim(),
    PaymentMethod: input.metodoPago.trim().toUpperCase(),
    Exportation: (input.exportacion ?? "01").trim(),
    Issuer: {
      Rfc: emisorRfc,
      Name: input.emisor.nombre.trim(),
      FiscalRegime: input.emisor.regimenFiscal.trim(),
    },
    Receiver: {
      Rfc: receptorRfc,
      Name:
        receptorRfc === GENERIC_PUBLIC_RFC
          ? "PUBLICO EN GENERAL"
          : input.receptor.nombre.trim(),
      CfdiUse: input.receptor.usoCfdi.trim(),
      FiscalRegime: input.receptor.regimenFiscalReceptor.trim(),
      TaxZipCode: input.receptor.domicilioFiscalReceptor.trim(),
    },
    ...(input.informacionGlobal
      ? {
          GlobalInformation: {
            Periodicity: input.informacionGlobal.periodicidad.trim(),
            Months: input.informacionGlobal.meses.trim(),
            Year: input.informacionGlobal.anio,
          },
        }
      : {}),
    Items: items,
  };
}

export interface PacStampRequest {
  cfdiPayload: Cfdi40Payload;
  idempotencyKey?: string;
}

export interface PacStampResult {
  provider: string;
  pacId: string;
  uuid: string;
  stampedAt: string;
  status: "STAMPED";
  xmlContent: string;
  pdfContent: string;
  satCertNumber: string;
  facturamaPayload: FacturamaCfdi40Payload;
}

export type CfdiCancelMotivo = "01" | "02" | "03" | "04";

export interface PacCancelRequest {
  uuid: string;
  emisorRfc: string;
  motivo: CfdiCancelMotivo;
  folioSustitucion?: string;
}

export interface PacCancelResult {
  provider: string;
  uuid: string;
  status: "CANCELLED";
  cancelledAt: string;
  acuseXml: string;
}

export interface PacStampingAdapter {
  readonly providerName: string;
  stamp(request: PacStampRequest): Promise<PacStampResult>;
  cancel(request: PacCancelRequest): Promise<PacCancelResult>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function deterministicUuidV4(seedInput: string): string {
  const parts = [
    fnv1a32(`s1:${seedInput}`, 0x811c9dc5),
    fnv1a32(`s2:${seedInput}`, 0x9e3779b1),
    fnv1a32(`s3:${seedInput}`, 0x85ebca6b),
    fnv1a32(`s4:${seedInput}`, 0xc2b2ae35),
  ];

  const bytes = new Uint8Array(16);
  for (let p = 0; p < 4; p++) {
    const val = parts[p]!;
    bytes[p * 4] = (val >>> 24) & 0xff;
    bytes[p * 4 + 1] = (val >>> 16) & 0xff;
    bytes[p * 4 + 2] = (val >>> 8) & 0xff;
    bytes[p * 4 + 3] = val & 0xff;
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function escapeXmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Creates a deterministic sandbox PAC adapter that validates CFDI 4.0 payloads,
 * builds Facturama JSON, and stamps a deterministic mock SAT UUIDv4 with XML/PDF placeholders.
 */
export function createSandboxPacAdapter(options?: {
  fixedTimestamp?: string;
  satCertNumber?: string;
}): PacStampingAdapter {
  const stampedAt = options?.fixedTimestamp ?? "2026-01-01T12:00:00.000Z";
  const satCertNumber = options?.satCertNumber ?? "00001000000509846663";

  return {
    providerName: "facturama-sandbox",

    async stamp(request: PacStampRequest): Promise<PacStampResult> {
      const facturamaPayload = buildFacturamaCfdiPayload(request.cfdiPayload);
      const seedPayload = JSON.stringify({
        key: request.idempotencyKey ?? null,
        facturamaPayload,
      });
      const uuid = deterministicUuidV4(seedPayload);
      const pacId = `sbx_${uuid.replaceAll("-", "").slice(0, 16)}`;
      const totalAmount = facturamaPayload.Items.reduce((acc, i) => acc + i.Total, 0).toFixed(2);

      const xmlContent = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<cfdi:Comprobante Version="4.0" Serie="${escapeXmlAttr(facturamaPayload.Serie ?? "")}" Folio="${escapeXmlAttr(facturamaPayload.Folio ?? "")}" Moneda="${escapeXmlAttr(facturamaPayload.Currency)}" Total="${totalAmount}" LugarExpedicion="${escapeXmlAttr(facturamaPayload.ExpeditionPlace)}">`,
        `  <cfdi:Emisor Rfc="${escapeXmlAttr(facturamaPayload.Issuer.Rfc)}" Nombre="${escapeXmlAttr(facturamaPayload.Issuer.Name)}" RegimenFiscal="${escapeXmlAttr(facturamaPayload.Issuer.FiscalRegime)}" />`,
        `  <cfdi:Receptor Rfc="${escapeXmlAttr(facturamaPayload.Receiver.Rfc)}" Nombre="${escapeXmlAttr(facturamaPayload.Receiver.Name)}" DomicilioFiscalReceptor="${escapeXmlAttr(facturamaPayload.Receiver.TaxZipCode)}" RegimenFiscalReceptor="${escapeXmlAttr(facturamaPayload.Receiver.FiscalRegime)}" UsoCFDI="${escapeXmlAttr(facturamaPayload.Receiver.CfdiUse)}" />`,
        "  <cfdi:Complemento>",
        `    <tfd:TimbreFiscalDigital Version="1.1" UUID="${uuid}" FechaTimbrado="${stampedAt}" NoCertificadoSAT="${satCertNumber}" />`,
        "  </cfdi:Complemento>",
        "</cfdi:Comprobante>",
      ].join("\n");

      const pdfContent = `%PDF-1.4\n% DOLPHIN SANDBOX CFDI 4.0 PLACEHOLDER\n% UUID: ${uuid}\n% EMISOR: ${facturamaPayload.Issuer.Rfc}\n% RECEPTOR: ${facturamaPayload.Receiver.Rfc}\n% TOTAL: ${totalAmount} ${facturamaPayload.Currency}\n`;

      return {
        provider: "facturama-sandbox",
        pacId,
        uuid,
        stampedAt,
        status: "STAMPED",
        xmlContent,
        pdfContent,
        satCertNumber,
        facturamaPayload,
      };
    },

    async cancel(request: PacCancelRequest): Promise<PacCancelResult> {
      const uuid = request.uuid.trim().toLowerCase();
      if (!UUID_REGEX.test(uuid)) {
        throw new CfdiValidationError("UUID fiscal inválido para cancelación", [
          { code: "INVALID_UUID", field: "uuid", message: `UUID inválido: "${request.uuid}"` },
        ]);
      }
      const rfcRes = validateMxRfc(request.emisorRfc);
      if (!rfcRes.isValid) {
        throw new CfdiValidationError("RFC de emisor inválido para cancelación", [
          {
            code: "INVALID_EMISOR_RFC",
            field: "emisorRfc",
            message: rfcRes.error ?? "RFC inválido",
          },
        ]);
      }
      if (request.motivo === "01") {
        const subUuid = request.folioSustitucion?.trim().toLowerCase() ?? "";
        if (!UUID_REGEX.test(subUuid)) {
          throw new CfdiValidationError(
            "Motivo '01' requiere folioSustitucion con UUID válido",
            [
              {
                code: "MISSING_FOLIO_SUSTITUCION",
                field: "folioSustitucion",
                message: "Motivo 01 requiere un folio fiscal de sustitución válido",
              },
            ]
          );
        }
      }

      const acuseXml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<Acuse Fecha="${stampedAt}" RfcEmisor="${rfcRes.normalizedRfc}" UUID="${uuid}" Motivo="${request.motivo}" Estatus="Cancelado" />`,
      ].join("\n");

      return {
        provider: "facturama-sandbox",
        uuid,
        status: "CANCELLED",
        cancelledAt: stampedAt,
        acuseXml,
      };
    },
  };
}
