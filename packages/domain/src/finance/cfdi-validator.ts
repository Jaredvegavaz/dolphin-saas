import { Cents } from "../money/index";
import {
  Cfdi40Payload,
  CfdiConcepto,
  MX_POSTAL_CODE_REGEX,
  MX_RFC_REGEX,
  SAT_EXPORTACION_CODES,
  SAT_FORMA_PAGO_CODES,
  SAT_GLOBAL_MESES_CODES,
  SAT_GLOBAL_PERIODICIDAD_CODES,
  SAT_METODO_PAGO_CODES,
  SAT_OBJETO_IMP_CODES,
  SAT_REGIMEN_FISCAL_CODES,
  SAT_TIPO_COMPROBANTE_CODES,
  SAT_USO_CFDI_CODES,
  GENERIC_FOREIGN_RFC,
  GENERIC_PUBLIC_RFC,
} from "./cfdi-catalogs";

export interface MxRfcValidationResult {
  isValid: boolean;
  normalizedRfc: string;
  personType?: "MORAL" | "FISICA";
  isGenericPublic: boolean;
  isGenericForeign: boolean;
  error?: string;
}

/**
 * Validates Mexican RFC against SAT format `^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$`,
 * recognizing generic public (`XAXX010101000`) and foreign (`XEXX010101000`) RFCs.
 */
export function validateMxRfc(rfc: string): MxRfcValidationResult {
  const normalizedRfc = rfc.trim().toUpperCase();
  if (!MX_RFC_REGEX.test(normalizedRfc)) {
    return {
      isValid: false,
      normalizedRfc,
      isGenericPublic: false,
      isGenericForeign: false,
      error: `RFC inválido: "${rfc}". Se esperaba formato SAT de 12 o 13 caracteres`,
    };
  }

  return {
    isValid: true,
    normalizedRfc,
    personType: normalizedRfc.length === 12 ? "MORAL" : "FISICA",
    isGenericPublic: normalizedRfc === GENERIC_PUBLIC_RFC,
    isGenericForeign: normalizedRfc === GENERIC_FOREIGN_RFC,
  };
}

export interface CfdiValidationIssue {
  code: string;
  field: string;
  message: string;
}

export interface Cfdi40ValidationResult {
  isValid: boolean;
  errors: CfdiValidationIssue[];
}

export class CfdiValidationError extends Error {
  readonly issues: readonly CfdiValidationIssue[];

  constructor(message: string, issues: readonly CfdiValidationIssue[]) {
    super(message);
    this.name = "CfdiValidationError";
    this.issues = issues;
    Object.setPrototypeOf(this, CfdiValidationError.prototype);
  }
}

function inCatalog(value: string, catalog: readonly string[]): boolean {
  return catalog.includes(value);
}

function addIssue(
  errors: CfdiValidationIssue[],
  code: string,
  field: string,
  message: string
): void {
  errors.push({ code, field, message });
}

function validateConcepto(
  concepto: CfdiConcepto,
  index: number,
  errors: CfdiValidationIssue[]
): { importeCents: Cents; descuentoCents: Cents; taxCents: Cents } {
  const p = `conceptos[${index}]`;
  if (!/^\d{8}$/.test(concepto.claveProdServ.trim())) {
    addIssue(errors, "INVALID_CLAVE_PROD_SERV", `${p}.claveProdServ`, "ClaveProdServ de 8 dígitos");
  }
  if (!concepto.claveUnidad.trim()) {
    addIssue(errors, "MISSING_CLAVE_UNIDAD", `${p}.claveUnidad`, "ClaveUnidad es obligatoria");
  }
  if (!concepto.descripcion.trim()) {
    addIssue(errors, "MISSING_DESCRIPCION", `${p}.descripcion`, "La descripción es obligatoria");
  }
  if (!Number.isFinite(concepto.cantidad) || concepto.cantidad <= 0) {
    addIssue(errors, "INVALID_CANTIDAD", `${p}.cantidad`, "La cantidad debe ser mayor a cero");
  }

  const importe =
    Number.isSafeInteger(concepto.importeCents) && concepto.importeCents >= 0
      ? concepto.importeCents
      : -1;
  const descuento =
    concepto.descuentoCents === undefined
      ? 0
      : Number.isSafeInteger(concepto.descuentoCents) && concepto.descuentoCents >= 0
        ? concepto.descuentoCents
        : -1;

  if (importe < 0) {
    addIssue(errors, "INVALID_IMPORTE", `${p}.importeCents`, "importeCents inválido");
  }
  if (descuento < 0 || (importe >= 0 && descuento > importe)) {
    addIssue(errors, "INVALID_DESCUENTO", `${p}.descuentoCents`, "descuentoCents fuera de rango");
  }

  const objetoImp = concepto.objetoImp.trim();
  if (!inCatalog(objetoImp, SAT_OBJETO_IMP_CODES)) {
    addIssue(errors, "INVALID_OBJETO_IMP", `${p}.objetoImp`, `ObjetoImp inválido: "${objetoImp}"`);
  }

  const taxes = concepto.impuestos ?? [];
  if (objetoImp === "02" && taxes.length === 0) {
    addIssue(
      errors,
      "MISSING_TAXES_FOR_OBJETO_IMP_02",
      `${p}.impuestos`,
      "ObjetoImp '02' requiere al menos un impuesto desglosado"
    );
  }
  if (objetoImp === "01" && taxes.length > 0) {
    addIssue(
      errors,
      "TAXES_FORBIDDEN_FOR_OBJETO_IMP_01",
      `${p}.impuestos`,
      "ObjetoImp '01' no debe incluir impuestos"
    );
  }

  let taxCents = 0;
  for (let tIdx = 0; tIdx < taxes.length; tIdx++) {
    const tax = taxes[tIdx]!;
    if (!Number.isSafeInteger(tax.baseCents) || tax.baseCents < 0) {
      addIssue(errors, "INVALID_TAX_BASE", `${p}.impuestos[${tIdx}].baseCents`, "baseCents inválido");
    }
    if (!Number.isSafeInteger(tax.importeCents) || tax.importeCents < 0) {
      addIssue(
        errors,
        "INVALID_TAX_IMPORTE",
        `${p}.impuestos[${tIdx}].importeCents`,
        "importeCents inválido"
      );
    } else {
      taxCents += tax.importeCents;
    }
  }

  return {
    importeCents: Math.max(0, importe),
    descuentoCents: Math.max(0, descuento),
    taxCents,
  };
}

/**
 * Validates a CFDI 4.0 payload against SAT Annex 20 rules:
 * - 5-digit postal codes (LugarExpedicion, DomicilioFiscalReceptor)
 * - Valid Emisor & Receptor RFCs and SAT catalogs
 * - PUE (FormaPago != "99") vs PPD (FormaPago === "99")
 * - Global Invoice (XAXX010101000): Regimen="616", UsoCFDI="S01",
 *   DomicilioFiscalReceptor === LugarExpedicion, and InformacionGlobal
 * - Conceptos & centavo totals consistency
 */
export function validateCfdi40Payload(payload: Cfdi40Payload): Cfdi40ValidationResult {
  const errors: CfdiValidationIssue[] = [];

  if (payload.version !== undefined && payload.version !== "4.0") {
    addIssue(errors, "INVALID_VERSION", "version", `Versión inválida: "${payload.version}"`);
  }

  const tipo = (payload.tipoDeComprobante ?? "I").trim();
  if (!inCatalog(tipo, SAT_TIPO_COMPROBANTE_CODES)) {
    addIssue(errors, "INVALID_TIPO_COMPROBANTE", "tipoDeComprobante", `Tipo inválido: "${tipo}"`);
  }

  const exportacion = (payload.exportacion ?? "01").trim();
  if (!inCatalog(exportacion, SAT_EXPORTACION_CODES)) {
    addIssue(errors, "INVALID_EXPORTACION", "exportacion", `Exportacion inválida: "${exportacion}"`);
  }

  const lugarExpedicion = payload.lugarExpedicion.trim();
  if (!MX_POSTAL_CODE_REGEX.test(lugarExpedicion)) {
    addIssue(errors, "INVALID_LUGAR_EXPEDICION", "lugarExpedicion", "LugarExpedicion de 5 dígitos");
  }

  const emisorRfc = validateMxRfc(payload.emisor.rfc);
  if (!emisorRfc.isValid || emisorRfc.isGenericPublic) {
    addIssue(
      errors,
      "INVALID_EMISOR_RFC",
      "emisor.rfc",
      emisorRfc.error ?? "El RFC del emisor no puede ser genérico"
    );
  }
  if (!payload.emisor.nombre.trim()) {
    addIssue(errors, "MISSING_EMISOR_NOMBRE", "emisor.nombre", "Nombre del emisor obligatorio");
  }
  if (!inCatalog(payload.emisor.regimenFiscal.trim(), SAT_REGIMEN_FISCAL_CODES)) {
    addIssue(
      errors,
      "INVALID_EMISOR_REGIMEN",
      "emisor.regimenFiscal",
      `Régimen emisor inválido: "${payload.emisor.regimenFiscal}"`
    );
  }

  const receptorRfc = validateMxRfc(payload.receptor.rfc);
  if (!receptorRfc.isValid) {
    addIssue(errors, "INVALID_RECEPTOR_RFC", "receptor.rfc", receptorRfc.error ?? "RFC inválido");
  }
  if (!payload.receptor.nombre.trim()) {
    addIssue(errors, "MISSING_RECEPTOR_NOMBRE", "receptor.nombre", "Nombre del receptor obligatorio");
  }

  const domicilioReceptor = payload.receptor.domicilioFiscalReceptor.trim();
  if (!MX_POSTAL_CODE_REGEX.test(domicilioReceptor)) {
    addIssue(
      errors,
      "INVALID_DOMICILIO_RECEPTOR",
      "receptor.domicilioFiscalReceptor",
      "DomicilioFiscalReceptor debe ser código postal de 5 dígitos"
    );
  }

  const regimenReceptor = payload.receptor.regimenFiscalReceptor.trim();
  if (!inCatalog(regimenReceptor, SAT_REGIMEN_FISCAL_CODES)) {
    addIssue(
      errors,
      "INVALID_RECEPTOR_REGIMEN",
      "receptor.regimenFiscalReceptor",
      `RegimenFiscalReceptor inválido: "${regimenReceptor}"`
    );
  }

  const usoCfdi = payload.receptor.usoCfdi.trim();
  if (!inCatalog(usoCfdi, SAT_USO_CFDI_CODES)) {
    addIssue(errors, "INVALID_USO_CFDI", "receptor.usoCfdi", `UsoCFDI inválido: "${usoCfdi}"`);
  }

  const metodoPago = payload.metodoPago.trim().toUpperCase();
  const formaPago = payload.formaPago.trim();
  if (!inCatalog(metodoPago, SAT_METODO_PAGO_CODES)) {
    addIssue(errors, "INVALID_METODO_PAGO", "metodoPago", "MetodoPago debe ser PUE o PPD");
  }
  if (!inCatalog(formaPago, SAT_FORMA_PAGO_CODES)) {
    addIssue(errors, "INVALID_FORMA_PAGO", "formaPago", `FormaPago inválida: "${formaPago}"`);
  }
  if (metodoPago === "PPD" && formaPago !== "99") {
    addIssue(
      errors,
      "PPD_REQUIRES_FORMA_PAGO_99",
      "formaPago",
      "MetodoPago 'PPD' requiere FormaPago '99'"
    );
  }
  if (metodoPago === "PUE" && formaPago === "99") {
    addIssue(
      errors,
      "PUE_FORBIDS_FORMA_PAGO_99",
      "formaPago",
      "MetodoPago 'PUE' no permite FormaPago '99'"
    );
  }

  if (receptorRfc.isGenericPublic) {
    if (regimenReceptor !== "616") {
      addIssue(
        errors,
        "GLOBAL_REQUIRES_REGIMEN_616",
        "receptor.regimenFiscalReceptor",
        "Factura Global requiere RegimenFiscalReceptor '616'"
      );
    }
    if (usoCfdi !== "S01") {
      addIssue(
        errors,
        "GLOBAL_REQUIRES_USO_S01",
        "receptor.usoCfdi",
        "Factura Global requiere UsoCFDI 'S01'"
      );
    }
    if (domicilioReceptor !== lugarExpedicion) {
      addIssue(
        errors,
        "GLOBAL_ZIP_MUST_MATCH_EXPEDITION",
        "receptor.domicilioFiscalReceptor",
        "Factura Global requiere DomicilioFiscalReceptor === LugarExpedicion"
      );
    }
    if (!payload.informacionGlobal) {
      addIssue(
        errors,
        "GLOBAL_REQUIRES_INFORMACION_GLOBAL",
        "informacionGlobal",
        "Factura Global requiere InformacionGlobal"
      );
    } else {
      if (!inCatalog(payload.informacionGlobal.periodicidad.trim(), SAT_GLOBAL_PERIODICIDAD_CODES)) {
        addIssue(
          errors,
          "INVALID_GLOBAL_PERIODICIDAD",
          "informacionGlobal.periodicidad",
          "Periodicidad inválida (01-05)"
        );
      }
      if (!inCatalog(payload.informacionGlobal.meses.trim(), SAT_GLOBAL_MESES_CODES)) {
        addIssue(
          errors,
          "INVALID_GLOBAL_MESES",
          "informacionGlobal.meses",
          "Meses inválido (01-18)"
        );
      }
      if (
        !Number.isSafeInteger(payload.informacionGlobal.anio) ||
        payload.informacionGlobal.anio < 2020 ||
        payload.informacionGlobal.anio > 2099
      ) {
        addIssue(errors, "INVALID_GLOBAL_ANIO", "informacionGlobal.anio", "Año inválido");
      }
    }
  } else if (payload.informacionGlobal) {
    addIssue(
      errors,
      "INFORMACION_GLOBAL_ONLY_FOR_XAXX",
      "informacionGlobal",
      "InformacionGlobal solo aplica para RFC XAXX010101000"
    );
  }

  if (payload.conceptos.length === 0) {
    addIssue(errors, "EMPTY_CONCEPTOS", "conceptos", "Debe incluir al menos un concepto");
  }

  let sumImporteCents = 0;
  let sumDescuentoCents = 0;
  let sumTaxCents = 0;
  for (let i = 0; i < payload.conceptos.length; i++) {
    const res = validateConcepto(payload.conceptos[i]!, i, errors);
    sumImporteCents += res.importeCents;
    sumDescuentoCents += res.descuentoCents;
    sumTaxCents += res.taxCents;
  }

  if (payload.subtotalCents !== undefined && payload.subtotalCents !== sumImporteCents) {
    addIssue(errors, "SUBTOTAL_MISMATCH", "subtotalCents", "subtotalCents no coincide");
  }
  if (payload.descuentoCents !== undefined && payload.descuentoCents !== sumDescuentoCents) {
    addIssue(errors, "DESCUENTO_MISMATCH", "descuentoCents", "descuentoCents no coincide");
  }
  if (
    payload.totalImpuestosTrasladadosCents !== undefined &&
    payload.totalImpuestosTrasladadosCents !== sumTaxCents
  ) {
    addIssue(
      errors,
      "TAX_TOTAL_MISMATCH",
      "totalImpuestosTrasladadosCents",
      "totalImpuestosTrasladadosCents no coincide"
    );
  }
  const expectedTotalCents = sumImporteCents - sumDescuentoCents + sumTaxCents;
  if (payload.totalCents !== undefined && payload.totalCents !== expectedTotalCents) {
    addIssue(errors, "TOTAL_MISMATCH", "totalCents", "totalCents no coincide con conceptos");
  }

  return { isValid: errors.length === 0, errors };
}
