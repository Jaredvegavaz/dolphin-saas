import { z } from "zod";
import {
  GENERIC_PUBLIC_RFC,
  MX_POSTAL_CODE_REGEX,
  SAT_REGIMEN_FISCAL_CODES,
  SAT_USO_CFDI_CODES,
  toCentsFromPesos,
  validateMxRfc,
} from "@dolphin/domain";

const PESOS_INPUT_REGEX = /^\$?\s*\d{1,7}(?:,\d{3})*(?:\.\d{1,2})?$/;

/**
 * Parses an exact MXN pesos string (e.g. "690.00", "$1,250.5") into positive integer cents.
 * Returns null if the input is malformed, non-positive, or has >2 decimal places.
 */
export function parseTotalPesosToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!PESOS_INPUT_REGEX.test(trimmed)) {
    return null;
  }
  const normalized = trimmed.replace(/[$,\s]/g, "");
  try {
    const cents = toCentsFromPesos(normalized);
    return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
  } catch {
    return null;
  }
}

export const ticketCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(3, "Ingresa el código del ticket (mínimo 3 caracteres)")
  .max(40, "El código del ticket es demasiado largo")
  .regex(
    /^[A-Z0-9-]+$/,
    "El código del ticket solo puede contener letras, números y guiones",
  );

export const ticketPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4,8}$/, "El PIN del ticket debe contener entre 4 y 8 dígitos");

export const totalPesosSchema = z
  .string()
  .trim()
  .min(1, "Ingresa el monto total exacto del ticket")
  .refine(
    (val) => parseTotalPesosToCents(val) !== null,
    "Ingresa un monto válido en pesos (ej. 690.00)",
  );

export const lookupSelfInvoiceSchema = z.object({
  ticketCode: ticketCodeSchema,
  pinCode: ticketPinSchema,
  totalPesos: totalPesosSchema,
});

export type LookupSelfInvoiceInput = z.infer<typeof lookupSelfInvoiceSchema>;

export const mxRfcSchema = z
  .string()
  .trim()
  .toUpperCase()
  .superRefine((val, ctx) => {
    const res = validateMxRfc(val);
    if (!res.isValid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          res.error ??
          "RFC inválido. Debe tener 12 caracteres (Persona Moral) o 13 (Persona Física).",
      });
      return;
    }
    if (res.normalizedRfc === GENERIC_PUBLIC_RFC) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Ingresa tu RFC propio (no el genérico XAXX010101000) para emitir una factura nominativa",
      });
    }
  });

export const fiscalReceiverSchema = z.object({
  rfc: mxRfcSchema,
  legalName: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Ingresa la Razón Social o nombre completo tal como aparece en tu Constancia")
    .max(254, "La Razón Social no debe exceder 254 caracteres"),
  fiscalZip: z
    .string()
    .trim()
    .regex(MX_POSTAL_CODE_REGEX, "Ingresa un Código Postal fiscal válido de 5 dígitos"),
  regimenFiscal: z.enum(SAT_REGIMEN_FISCAL_CODES, {
    message: "Selecciona un Régimen Fiscal del catálogo SAT",
  }),
  usoCfdi: z.enum(SAT_USO_CFDI_CODES, {
    message: "Selecciona un Uso de CFDI válido",
  }),
  emailForCfdi: z
    .string()
    .trim()
    .toLowerCase()
    .email("Ingresa un correo electrónico válido para recibir tu factura")
    .max(160, "El correo electrónico es demasiado largo"),
});

export type FiscalReceiverInput = z.infer<typeof fiscalReceiverSchema>;

export const claimSelfInvoiceSchema = lookupSelfInvoiceSchema.merge(
  fiscalReceiverSchema,
);

export type ClaimSelfInvoiceInput = z.infer<typeof claimSelfInvoiceSchema>;
