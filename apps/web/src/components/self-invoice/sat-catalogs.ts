import {
  SAT_REGIMEN_FISCAL_CODES,
  SAT_USO_CFDI_CODES,
} from "@dolphin/domain";

export type SatRegimenCode = (typeof SAT_REGIMEN_FISCAL_CODES)[number];
export type SatUsoCfdiCode = (typeof SAT_USO_CFDI_CODES)[number];

export interface SatCatalogOption<T extends string> {
  code: T;
  label: string;
}

const REGIMEN_LABELS: Record<SatRegimenCode, string> = {
  "601": "General de Ley Personas Morales",
  "603": "Personas Morales con Fines no Lucrativos",
  "605": "Sueldos y Salarios e Ingresos Asimilados a Salarios",
  "606": "Arrendamiento",
  "607": "Régimen de Enajenación o Adquisición de Bienes",
  "608": "Demás ingresos",
  "610": "Residentes en el Extranjero sin Establecimiento Permanente en México",
  "611": "Ingresos por Dividendos (socios y accionistas)",
  "612": "Personas Físicas con Actividades Empresariales y Profesionales",
  "614": "Ingresos por intereses",
  "615": "Régimen de los ingresos por obtención de premios",
  "616": "Sin obligaciones fiscales",
  "620": "Sociedades Cooperativas de Producción que optan por diferir sus ingresos",
  "621": "Incorporación Fiscal",
  "622": "Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras",
  "623": "Opcional para Grupos de Sociedades",
  "624": "Coordinados",
  "625": "Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas",
  "626": "Régimen Simplificado de Confianza (RESICO)",
};

const USO_CFDI_LABELS: Record<SatUsoCfdiCode, string> = {
  G01: "Adquisición de mercancías",
  G02: "Devoluciones, descuentos o bonificaciones",
  G03: "Gastos en general",
  I01: "Construcciones",
  I02: "Mobiliario y equipo de oficina por inversiones",
  I03: "Equipo de transporte",
  I04: "Equipo de cómputo y accesorios",
  I05: "Dados, troqueles, moldes, matrices y herramental",
  I06: "Comunicaciones telefónicas",
  I07: "Comunicaciones satelitales",
  I08: "Otra maquinaria y equipo",
  D01: "Honorarios médicos, dentales y gastos hospitalarios",
  D02: "Gastos médicos por incapacidad o discapacidad",
  D03: "Gastos funerales",
  D04: "Donativos",
  D05: "Intereses reales efectivamente pagados por créditos hipotecarios",
  D06: "Aportaciones voluntarias al SAR",
  D07: "Primas por seguros de gastos médicos",
  D08: "Gastos de transportación escolar obligatoria",
  D09: "Depósitos en cuentas para el ahorro, primas de pensiones",
  D10: "Pagos por servicios educativos (colegiaturas)",
  S01: "Sin efectos fiscales",
  CP01: "Pagos",
  CN01: "Nómina",
};

export const SAT_REGIMEN_OPTIONS: ReadonlyArray<SatCatalogOption<SatRegimenCode>> =
  SAT_REGIMEN_FISCAL_CODES.map((code) => ({
    code,
    label: `${code} — ${REGIMEN_LABELS[code]}`,
  }));

export const SAT_USO_CFDI_OPTIONS: ReadonlyArray<SatCatalogOption<SatUsoCfdiCode>> =
  SAT_USO_CFDI_CODES.map((code) => ({
    code,
    label: `${code} — ${USO_CFDI_LABELS[code]}`,
  }));

export const SAT_FORMA_PAGO_LABELS: Readonly<Record<string, string>> = {
  "01": "01 — Efectivo",
  "02": "02 — Cheque nominativo",
  "03": "03 — Transferencia electrónica de fondos",
  "04": "04 — Tarjeta de crédito",
  "05": "05 — Monedero electrónico",
  "06": "06 — Dinero electrónico",
  "08": "08 — Vales de despensa",
  "28": "28 — Tarjeta de débito",
  "29": "29 — Tarjeta de servicios",
  "99": "99 — Por definir",
};

export function getSatRegimenLabel(code: string): string {
  const label = REGIMEN_LABELS[code as SatRegimenCode];
  return label ? `${code} — ${label}` : code;
}

export function getSatUsoCfdiLabel(code: string): string {
  const label = USO_CFDI_LABELS[code as SatUsoCfdiCode];
  return label ? `${code} — ${label}` : code;
}

export function getSatFormaPagoLabel(code: string): string {
  return SAT_FORMA_PAGO_LABELS[code] ?? code;
}

export function formatMxDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function downloadXmlDocument(
  xmlContent: string,
  filename: string,
): void {
  const blob = new Blob([xmlContent], { type: "application/xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
