import { z } from "zod";
import { BasisPointsSchema, CentsSchema } from "../money/index";

export const TaxCategorySchema = z.enum(["IVA", "IEPS", "ISH", "EXEMPT", "OTHER"]);
export type TaxCategory = z.infer<typeof TaxCategorySchema>;

export const TaxAmountTypeSchema = z.enum(["PERCENT", "FIXED"]);
export type TaxAmountType = z.infer<typeof TaxAmountTypeSchema>;

export const TaxDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  receiptLabel: z.string().min(1).optional(),
  taxCategory: TaxCategorySchema,
  amountType: TaxAmountTypeSchema.default("PERCENT"),
  rateBps: BasisPointsSchema.min(0).max(100000).default(0),
  fixedCents: CentsSchema.default(0),
  priceInclude: z.boolean().default(true),
  includeBaseAmount: z.boolean().default(false),
  isBaseAffected: z.boolean().default(false),
  sequence: z.number().int().default(10),
  isExempt: z.boolean().default(false),
});
export type TaxDefinition = z.infer<typeof TaxDefinitionSchema>;

export const FiscalPositionTaxMapSchema = z.object({
  sourceTaxId: z.string().min(1),
  destTaxId: z.string().min(1).nullable(),
});
export type FiscalPositionTaxMap = z.infer<typeof FiscalPositionTaxMapSchema>;

export const FiscalPositionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  maps: z.array(FiscalPositionTaxMapSchema),
});
export type FiscalPosition = z.infer<typeof FiscalPositionSchema>;

export const MX_TAX_PRESETS = {
  IVA_16_INCL: {
    id: "mx_iva_16_incl",
    name: "IVA 16%",
    receiptLabel: "IVA 16%",
    taxCategory: "IVA" as const,
    amountType: "PERCENT" as const,
    rateBps: 1600,
    fixedCents: 0,
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    isExempt: false,
  },
  IVA_16_EXCL: {
    id: "mx_iva_16_excl",
    name: "IVA 16% (Más IVA)",
    receiptLabel: "IVA 16%",
    taxCategory: "IVA" as const,
    amountType: "PERCENT" as const,
    rateBps: 1600,
    fixedCents: 0,
    priceInclude: false,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    isExempt: false,
  },
  IVA_8_FRONTERA_INCL: {
    id: "mx_iva_8_incl",
    name: "IVA 8% Frontera",
    receiptLabel: "IVA 8%",
    taxCategory: "IVA" as const,
    amountType: "PERCENT" as const,
    rateBps: 800,
    fixedCents: 0,
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    isExempt: false,
  },
  IVA_8_FRONTERA_EXCL: {
    id: "mx_iva_8_excl",
    name: "IVA 8% Frontera (Más IVA)",
    receiptLabel: "IVA 8%",
    taxCategory: "IVA" as const,
    amountType: "PERCENT" as const,
    rateBps: 800,
    fixedCents: 0,
    priceInclude: false,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    isExempt: false,
  },
  IVA_0: {
    id: "mx_iva_0",
    name: "IVA 0%",
    receiptLabel: "IVA 0%",
    taxCategory: "IVA" as const,
    amountType: "PERCENT" as const,
    rateBps: 0,
    fixedCents: 0,
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    isExempt: false,
  },
  EXEMPT: {
    id: "mx_exempt",
    name: "Exento",
    receiptLabel: "Exento",
    taxCategory: "EXEMPT" as const,
    amountType: "PERCENT" as const,
    rateBps: 0,
    fixedCents: 0,
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: false,
    sequence: 20,
    isExempt: true,
  },
  IEPS_8_INCL: {
    id: "mx_ieps_8_incl",
    name: "IEPS 8%",
    receiptLabel: "IEPS 8%",
    taxCategory: "IEPS" as const,
    amountType: "PERCENT" as const,
    rateBps: 800,
    fixedCents: 0,
    priceInclude: true,
    includeBaseAmount: true,
    isBaseAffected: false,
    sequence: 10,
    isExempt: false,
  },
  IEPS_265_INCL: {
    id: "mx_ieps_265_incl",
    name: "IEPS 26.5%",
    receiptLabel: "IEPS 26.5%",
    taxCategory: "IEPS" as const,
    amountType: "PERCENT" as const,
    rateBps: 2650,
    fixedCents: 0,
    priceInclude: true,
    includeBaseAmount: true,
    isBaseAffected: false,
    sequence: 10,
    isExempt: false,
  },
} satisfies Record<string, TaxDefinition>;
