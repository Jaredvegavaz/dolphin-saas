import {
  DEFAULT_TIMEZONE,
  MX_POSTAL_CODE_REGEX,
  SAT_GLOBAL_MESES_CODES,
  SAT_REGIMEN_FISCAL_CODES,
  getTodayDateString,
  getZonedDateRange,
  toCentsFromPesos,
  validateMxRfc,
} from "@dolphin/domain";
import { z } from "zod";

export const FINANCE_DATE_RANGES = ["today", "7d", "30d", "month"] as const;
export type FinanceDateRangeKey = (typeof FINANCE_DATE_RANGES)[number];

export const FINANCE_DATE_RANGE_LABELS: Record<FinanceDateRangeKey, string> = {
  today: "Hoy",
  "7d": "7 días",
  "30d": "30 días",
  month: "Este mes",
};

export const JOURNAL_FILTER_CODES = ["ALL", "VENT", "COMP", "CAJA", "BANC"] as const;
export type JournalFilterCode = (typeof JOURNAL_FILTER_CODES)[number];

export const EXPENSE_CATEGORY_CODES = [
  "601.54.01",
  "601.56.01",
  "601.83.01",
  "115.02.01",
] as const;
export type ExpenseCategoryCode = (typeof EXPENSE_CATEGORY_CODES)[number];

export interface ExpenseCategoryMeta {
  code: ExpenseCategoryCode;
  label: string;
  satName: string;
  isDeductible: boolean;
  hint: string;
}

export const EXPENSE_CATEGORIES: readonly ExpenseCategoryMeta[] = [
  {
    code: "601.54.01",
    label: "Limpieza y suministros",
    satName: "Limpieza y suministros",
    isDeductible: true,
    hint: "Jabón, bolsas, servilletas y lo que se acaba",
  },
  {
    code: "601.56.01",
    label: "Reparaciones y mantenimiento",
    satName: "Mantenimiento y conservación",
    isDeductible: true,
    hint: "Equipo de cocina, refrigeradores y local",
  },
  {
    code: "601.83.01",
    label: "Compras sin factura",
    satName: "Gastos no deducibles (sin CFDI)",
    isDeductible: false,
    hint: "No se pueden deducir de impuestos",
  },
  {
    code: "115.02.01",
    label: "Ingredientes y bebidas",
    satName: "Materia prima",
    isDeductible: true,
    hint: "Lo que usas para preparar tus platillos",
  },
] as const;

export const EXPENSE_CATEGORY_BY_CODE: Readonly<
  Record<ExpenseCategoryCode, ExpenseCategoryMeta>
> = {
  "601.54.01": EXPENSE_CATEGORIES[0]!,
  "601.56.01": EXPENSE_CATEGORIES[1]!,
  "601.83.01": EXPENSE_CATEGORIES[2]!,
  "115.02.01": EXPENSE_CATEGORIES[3]!,
};

export const EXPENSE_PAID_BY_VALUES = [
  "COMPANY_CASH_DRAWER",
  "COMPANY_BANK",
  "EMPLOYEE_REIMBURSE",
] as const;
export type ExpensePaidByValue = (typeof EXPENSE_PAID_BY_VALUES)[number];

export const CFDI_PAC_PROVIDERS = ["SANDBOX", "FACTURAMA"] as const;
export type CfdiPacProviderValue = (typeof CFDI_PAC_PROVIDERS)[number];

export const CFDI_GLOBAL_PERIODICITIES = ["01", "02", "03", "04", "05"] as const;
export type CfdiGlobalPeriodicityValue =
  (typeof CFDI_GLOBAL_PERIODICITIES)[number];

export const CFDI_CANCEL_MOTIVES = ["01", "02", "03", "04"] as const;
export type CfdiCancelMotiveValue = (typeof CFDI_CANCEL_MOTIVES)[number];

export const SAT_REGIMEN_FISCAL_LABELS: Readonly<
  Record<(typeof SAT_REGIMEN_FISCAL_CODES)[number], string>
> = {
  "601": "601 — General de Ley Personas Morales",
  "603": "603 — Personas Morales con Fines no Lucrativos",
  "605": "605 — Sueldos y Salarios",
  "606": "606 — Arrendamiento",
  "607": "607 — Régimen de Enajenación o Adquisición de Bienes",
  "608": "608 — Demás ingresos",
  "610": "610 — Residentes en el Extranjero",
  "611": "611 — Ingresos por Dividendos",
  "612": "612 — Personas Físicas con Actividades Empresariales y Profesionales",
  "614": "614 — Ingresos por intereses",
  "615": "615 — Régimen de los ingresos por obtención de premios",
  "616": "616 — Sin obligaciones fiscales",
  "620": "620 — Sociedades Cooperativas de Producción",
  "621": "621 — Incorporación Fiscal",
  "622": "622 — Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras",
  "623": "623 — Opcional para Grupos de Sociedades",
  "624": "624 — Coordinados",
  "625": "625 — Actividades Empresariales con Plataformas Tecnológicas",
  "626": "626 — Régimen Simplificado de Confianza (RESICO)",
};

export const GLOBAL_PERIODICITY_LABELS: Readonly<
  Record<CfdiGlobalPeriodicityValue, string>
> = {
  "01": "01 — Diaria",
  "02": "02 — Semanal",
  "03": "03 — Quincenal",
  "04": "04 — Mensual",
  "05": "05 — Bimestral",
};

export const SAT_MONTH_LABELS: Readonly<Record<string, string>> = {
  "01": "01 — Enero",
  "02": "02 — Febrero",
  "03": "03 — Marzo",
  "04": "04 — Abril",
  "05": "05 — Mayo",
  "06": "06 — Junio",
  "07": "07 — Julio",
  "08": "08 — Agosto",
  "09": "09 — Septiembre",
  "10": "10 — Octubre",
  "11": "11 — Noviembre",
  "12": "12 — Diciembre",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parsePesosToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!cleaned || !/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  try {
    return toCentsFromPesos(cleaned);
  } catch {
    return null;
  }
}

export function formatCentsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function shiftCalendarDate(dateStr: string, deltaDays: number): string {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const shifted = new Date(
    Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr) + deltaDays),
  );
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function resolveFinanceDateRange(
  preset: FinanceDateRangeKey,
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): { start: Date; end: Date; startDateStr: string; endDateStr: string } {
  const endDateStr = getTodayDateString(timeZone, now);
  let startDateStr = endDateStr;

  if (preset === "7d") {
    startDateStr = shiftCalendarDate(endDateStr, -6);
  } else if (preset === "30d") {
    startDateStr = shiftCalendarDate(endDateStr, -29);
  } else if (preset === "month") {
    startDateStr = `${endDateStr.slice(0, 7)}-01`;
  }

  const { start } = getZonedDateRange(startDateStr, timeZone);
  const { end } = getZonedDateRange(endDateStr, timeZone);
  return { start, end, startDateStr, endDateStr };
}

export const financeDateRangeSchema = z.enum(FINANCE_DATE_RANGES);

export const postShiftToLedgerSchema = z.object({
  sessionId: z
    .string()
    .trim()
    .min(1, "Identificador de turno inválido")
    .optional(),
});

export type PostShiftToLedgerInput = z.infer<typeof postShiftToLedgerSchema>;

/** Takes the 16% IVA out of a total, so subtotal and IVA always add up to what was paid. */
export function splitExpenseTotal(
  totalCents: number,
  includesIva16: boolean,
): { subtotalCents: number; ivaCents: number } {
  if (!includesIva16) return { subtotalCents: totalCents, ivaCents: 0 };
  const subtotalCents = Math.round((totalCents * 100) / 116);
  return { subtotalCents, ivaCents: totalCents - subtotalCents };
}

export const recordExpenseSchema = z
  .object({
    categoryAccountCode: z.enum(EXPENSE_CATEGORY_CODES),
    description: z
      .string()
      .trim()
      .min(3, "La descripción debe tener al menos 3 caracteres")
      .max(200, "La descripción es demasiado larga"),
    expenseDate: z
      .string()
      .trim()
      .refine(
        (val) =>
          /^\d{4}-\d{2}-\d{2}$/.test(val) &&
          !Number.isNaN(Date.parse(`${val}T12:00:00.000Z`)),
        { message: "Fecha de gasto inválida (AAAA-MM-DD)" },
      ),
    /** What was paid, taxes included: the figure people have at hand. */
    totalCents: z
      .number()
      .int("El total debe ser entero en centavos")
      .min(1, "El monto del gasto debe ser mayor a $0.00")
      .max(100_000_000, "El monto excede el máximo permitido"),
    includeIva16: z.boolean().default(false),
    paidBy: z.enum(EXPENSE_PAID_BY_VALUES),
    employeeId: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    supplierName: z
      .string()
      .trim()
      .max(160, "El nombre del proveedor es demasiado largo")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    supplierRfc: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null))
      .refine((v) => v === null || validateMxRfc(v).isValid, {
        message: "RFC del proveedor inválido (12 o 13 caracteres SAT)",
      }),
    cfdiUuid: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
      .refine((v) => v === null || UUID_REGEX.test(v), {
        message: "UUID fiscal inválido (formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)",
      }),
  })
  .superRefine((data, ctx) => {
    if (data.categoryAccountCode === "601.83.01" && data.includeIva16) {
      ctx.addIssue({
        code: "custom",
        path: ["includeIva16"],
        message:
          "La cuenta 601.83.01 (no deducible) no desglosa IVA acreditable",
      });
    }
  });

export type RecordExpenseInput = z.infer<typeof recordExpenseSchema>;

export const fiscalConfigUpsertSchema = z.object({
  rfc: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .superRefine((v, ctx) => {
      const check = validateMxRfc(v);
      if (!check.isValid) {
        ctx.addIssue({
          code: "custom",
          message: check.error ?? "RFC del emisor inválido",
        });
        return;
      }
      if (check.isGenericPublic || check.isGenericForeign) {
        ctx.addIssue({
          code: "custom",
          message: "El RFC del emisor no puede ser genérico (XAXX/XEXX)",
        });
      }
    }),
  legalName: z
    .string()
    .trim()
    .min(2, "La razón social es obligatoria")
    .max(200, "La razón social es demasiado larga"),
  regimenFiscal: z.enum(SAT_REGIMEN_FISCAL_CODES, {
    message: "Selecciona un régimen fiscal SAT válido",
  }),
  expeditionZip: z
    .string()
    .trim()
    .regex(MX_POSTAL_CODE_REGEX, "El C.P. de expedición debe tener 5 dígitos"),
  pacProvider: z.enum(CFDI_PAC_PROVIDERS),
  defaultSerie: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9]{1,10}$/.test(v), {
      message: "La serie debe tener de 1 a 10 caracteres alfanuméricos",
    }),
});

export type FiscalConfigUpsertInput = z.infer<typeof fiscalConfigUpsertSchema>;

export const stampGlobalCfdiSchema = z.object({
  periodicidad: z.enum(CFDI_GLOBAL_PERIODICITIES).default("04"),
  meses: z.enum(SAT_GLOBAL_MESES_CODES),
  anio: z
    .number()
    .int("El año debe ser entero")
    .min(2020, "El año mínimo permitido es 2020")
    .max(2099, "El año máximo permitido es 2099"),
  orderIds: z.array(z.string().trim().min(1)).optional(),
});

export type StampGlobalCfdiInput = z.infer<typeof stampGlobalCfdiSchema>;

export const cancelCfdiSchema = z
  .object({
    cfdiId: z.string().trim().min(1, "Comprobante requerido"),
    motive: z.enum(CFDI_CANCEL_MOTIVES),
    replacementUuid: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null)),
  })
  .superRefine((data, ctx) => {
    if (data.motive === "01") {
      if (!data.replacementUuid || !UUID_REGEX.test(data.replacementUuid)) {
        ctx.addIssue({
          code: "custom",
          path: ["replacementUuid"],
          message:
            "El motivo 01 requiere el UUID válido del comprobante que sustituye",
        });
      }
    }
  });

export type CancelCfdiInput = z.infer<typeof cancelCfdiSchema>;
