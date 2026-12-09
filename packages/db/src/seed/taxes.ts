import {
  PricelistComputeType,
  PricelistScope,
  TaxCategory,
  type PrismaClient,
} from "@prisma/client";
import type { TaxesSeedOutput } from "./types";

interface TaxSeed {
  code: string;
  name: string;
  receiptLabel: string;
  taxCategory: TaxCategory;
  rateBps: number;
  priceInclude: boolean;
  includeBaseAmount: boolean;
  isBaseAffected: boolean;
  sequence: number;
  satTaxCode: string;
  satFactorType: string;
}

const MX_TAXES: readonly TaxSeed[] = [
  {
    code: "IVA_16",
    name: "IVA 16%",
    receiptLabel: "IVA 16%",
    taxCategory: TaxCategory.IVA,
    rateBps: 1600,
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    satTaxCode: "002",
    satFactorType: "TASA",
  },
  {
    code: "IVA_8",
    name: "IVA 8% Frontera",
    receiptLabel: "IVA 8%",
    taxCategory: TaxCategory.IVA,
    rateBps: 800,
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    satTaxCode: "002",
    satFactorType: "TASA",
  },
  {
    code: "IEPS_8",
    name: "IEPS 8%",
    receiptLabel: "IEPS 8%",
    taxCategory: TaxCategory.IEPS,
    rateBps: 800,
    priceInclude: true,
    includeBaseAmount: true,
    isBaseAffected: false,
    sequence: 10,
    satTaxCode: "003",
    satFactorType: "TASA",
  },
  {
    code: "IVA_0",
    name: "IVA 0%",
    receiptLabel: "IVA 0%",
    taxCategory: TaxCategory.IVA,
    rateBps: 0,
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: 20,
    satTaxCode: "002",
    satFactorType: "TASA",
  },
];

export async function seedTaxesAndPricing(
  client: PrismaClient,
  organizationId: string,
  locationIds: Record<string, string>,
): Promise<TaxesSeedOutput> {
  const taxIds: Record<string, string> = {};
  for (const taxSeed of MX_TAXES) {
    const tax = await client.tax.upsert({
      where: {
        organizationId_code: { organizationId, code: taxSeed.code },
      },
      update: {
        name: taxSeed.name,
        receiptLabel: taxSeed.receiptLabel,
        taxCategory: taxSeed.taxCategory,
        rateBps: taxSeed.rateBps,
        priceInclude: taxSeed.priceInclude,
        includeBaseAmount: taxSeed.includeBaseAmount,
        isBaseAffected: taxSeed.isBaseAffected,
        sequence: taxSeed.sequence,
        satTaxCode: taxSeed.satTaxCode,
        satFactorType: taxSeed.satFactorType,
        isActive: true,
      },
      create: {
        organizationId,
        ...taxSeed,
        isActive: true,
      },
    });
    taxIds[taxSeed.code] = tax.id;
  }

  const frontera8 = await client.fiscalPosition.upsert({
    where: {
      organizationId_name: { organizationId, name: "Frontera 8%" },
    },
    update: { isActive: true },
    create: {
      organizationId,
      name: "Frontera 8%",
      isActive: true,
    },
  });

  const iva16Id = taxIds["IVA_16"];
  const iva8Id = taxIds["IVA_8"];
  if (!iva16Id || !iva8Id) {
    throw new Error("Missing IVA_16 or IVA_8 tax IDs");
  }

  await client.fiscalPositionTaxMap.upsert({
    where: {
      fiscalPositionId_sourceTaxId: {
        fiscalPositionId: frontera8.id,
        sourceTaxId: iva16Id,
      },
    },
    update: { destTaxId: iva8Id },
    create: {
      organizationId,
      fiscalPositionId: frontera8.id,
      sourceTaxId: iva16Id,
      destTaxId: iva8Id,
    },
  });

  const generalPricelist = await client.pricelist.upsert({
    where: {
      organizationId_name: { organizationId, name: "Tarifa General" },
    },
    update: { isActive: true, locationId: null },
    create: {
      organizationId,
      locationId: null,
      name: "Tarifa General",
      isActive: true,
    },
  });

  const existingGeneralRule = await client.pricelistRule.findFirst({
    where: {
      organizationId,
      pricelistId: generalPricelist.id,
      scope: PricelistScope.ALL,
    },
  });
  if (!existingGeneralRule) {
    await client.pricelistRule.create({
      data: {
        organizationId,
        pricelistId: generalPricelist.id,
        scope: PricelistScope.ALL,
        computeType: PricelistComputeType.PERCENT_DISCOUNT,
        discountBps: 0,
        isActive: true,
      },
    });
  }

  const romaLocationId = locationIds["roma-norte"] ?? null;
  const happyHourPricelist = await client.pricelist.upsert({
    where: {
      organizationId_name: { organizationId, name: "Hora Feliz Barra" },
    },
    update: { isActive: true, locationId: romaLocationId },
    create: {
      organizationId,
      locationId: romaLocationId,
      name: "Hora Feliz Barra",
      isActive: true,
    },
  });

  return {
    taxIds,
    fiscalPositionIds: {
      "Frontera 8%": frontera8.id,
    },
    pricelistIds: {
      "Tarifa General": generalPricelist.id,
      "Hora Feliz Barra": happyHourPricelist.id,
    },
  };
}
