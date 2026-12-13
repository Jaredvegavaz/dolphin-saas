import { z } from "zod";
import { BasisPointsSchema, NonNegativeCentsSchema } from "../money/index";

export const MX_RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
export const MX_POSTAL_CODE_REGEX = /^\d{5}$/;
export const GENERIC_PUBLIC_RFC = "XAXX010101000";
export const GENERIC_FOREIGN_RFC = "XEXX010101000";

export const SAT_REGIMEN_FISCAL_CODES = [
  "601",
  "603",
  "605",
  "606",
  "607",
  "608",
  "610",
  "611",
  "612",
  "614",
  "615",
  "616",
  "620",
  "621",
  "622",
  "623",
  "624",
  "625",
  "626",
] as const;

export const SAT_USO_CFDI_CODES = [
  "G01",
  "G02",
  "G03",
  "I01",
  "I02",
  "I03",
  "I04",
  "I05",
  "I06",
  "I07",
  "I08",
  "D01",
  "D02",
  "D03",
  "D04",
  "D05",
  "D06",
  "D07",
  "D08",
  "D09",
  "D10",
  "S01",
  "CP01",
  "CN01",
] as const;

export const SAT_FORMA_PAGO_CODES = [
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "08",
  "12",
  "13",
  "14",
  "15",
  "17",
  "23",
  "24",
  "25",
  "26",
  "27",
  "28",
  "29",
  "30",
  "31",
  "99",
] as const;

export const SAT_METODO_PAGO_CODES = ["PUE", "PPD"] as const;
export const SAT_EXPORTACION_CODES = ["01", "02", "03", "04"] as const;
export const SAT_OBJETO_IMP_CODES = ["01", "02", "03", "04"] as const;
export const SAT_TIPO_COMPROBANTE_CODES = ["I", "E", "P", "N", "T"] as const;
export const SAT_GLOBAL_PERIODICIDAD_CODES = ["01", "02", "03", "04", "05"] as const;
export const SAT_GLOBAL_MESES_CODES = [
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
  "16",
  "17",
  "18",
] as const;

export const CfdiTaxSchema = z.object({
  impuesto: z.enum(["001", "002", "003"]),
  tipoFactor: z.enum(["Tasa", "Cuota", "Exento"]),
  rateBps: BasisPointsSchema.min(0).max(100000).default(0),
  baseCents: NonNegativeCentsSchema,
  importeCents: NonNegativeCentsSchema,
});

export type CfdiTaxLine = z.infer<typeof CfdiTaxSchema>;

export const CfdiConceptoSchema = z.object({
  claveProdServ: z.string().trim(),
  noIdentificacion: z.string().trim().optional(),
  cantidad: z.number().positive(),
  claveUnidad: z.string().trim(),
  unidad: z.string().trim().optional(),
  descripcion: z.string().trim(),
  valorUnitarioCents: NonNegativeCentsSchema,
  importeCents: NonNegativeCentsSchema,
  descuentoCents: NonNegativeCentsSchema.optional().default(0),
  objetoImp: z.string().trim(),
  impuestos: z.array(CfdiTaxSchema).optional(),
});

export type CfdiConcepto = z.infer<typeof CfdiConceptoSchema>;

export const CfdiInformacionGlobalSchema = z.object({
  periodicidad: z.string().trim(),
  meses: z.string().trim(),
  anio: z.number().int(),
});

export type CfdiInformacionGlobal = z.infer<typeof CfdiInformacionGlobalSchema>;

export interface Cfdi40Payload {
  version?: string;
  serie?: string;
  folio?: string;
  fecha?: string;
  tipoDeComprobante?: string;
  moneda?: string;
  lugarExpedicion: string;
  exportacion?: string;
  metodoPago: string;
  formaPago: string;
  emisor: {
    rfc: string;
    nombre: string;
    regimenFiscal: string;
  };
  receptor: {
    rfc: string;
    nombre: string;
    domicilioFiscalReceptor: string;
    regimenFiscalReceptor: string;
    usoCfdi: string;
  };
  informacionGlobal?: CfdiInformacionGlobal;
  conceptos: CfdiConcepto[];
  subtotalCents?: number;
  descuentoCents?: number;
  totalImpuestosTrasladadosCents?: number;
  totalCents?: number;
}
