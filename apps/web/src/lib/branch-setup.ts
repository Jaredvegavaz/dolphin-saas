import { createId, TaxCategory, type Prisma, type TenantTxClient } from "@dolphin/db";

export const DEFAULT_MEXICAN_TAXES = [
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
] as const;

const BORDER_FISCAL_POSITION = "Frontera 8%";

const DEFAULT_PAYMENT_METHODS = [
  { name: "Efectivo", bucket: "CASH", satFormaPagoCode: "01", opensCashDrawer: true, sequence: 10 },
  { name: "Tarjeta", bucket: "CARD", satFormaPagoCode: "04", opensCashDrawer: false, sequence: 20 },
  {
    name: "Transferencia",
    bucket: "TRANSFER",
    satFormaPagoCode: "03",
    opensCashDrawer: false,
    sequence: 30,
  },
] as const;

/** Signing up runs before there is a tenant client; adding a branch runs inside one. */
type AnyTransaction = TenantTxClient | Prisma.TransactionClient | SetupClient;

/** Both run the same queries; only their generated types differ. */
type SetupClient = Pick<
  Prisma.TransactionClient,
  | "tax"
  | "fiscalPosition"
  | "fiscalPositionTaxMap"
  | "posTerminalConfig"
  | "paymentMethodConfig"
  | "kitchenStation"
>;

export interface NewBranch {
  organizationId: string;
  locationId: string;
  taxZone: "GENERAL_16" | "BORDER_8";
}

async function ensureTaxes(tx: SetupClient, organizationId: string): Promise<void> {
  const existing = await tx.tax.count({ where: { organizationId } });
  if (existing > 0) return;
  await tx.tax.createMany({
    data: DEFAULT_MEXICAN_TAXES.map((tax) => ({ id: createId(), organizationId, ...tax })),
  });
}

/** Border branches charge 8% where the menu says 16%. Null when the owner removed those taxes. */
export async function ensureBorderFiscalPosition(
  client: AnyTransaction,
  organizationId: string,
): Promise<string | null> {
  const tx = client as SetupClient;
  const existing = await tx.fiscalPosition.findFirst({
    where: { organizationId, name: BORDER_FISCAL_POSITION },
    select: { id: true },
  });
  if (existing) return existing.id;

  const taxes = await tx.tax.findMany({
    where: { organizationId, code: { in: ["IVA_16", "IVA_8"] } },
    select: { id: true, code: true },
  });
  const source = taxes.find((tax) => tax.code === "IVA_16");
  const dest = taxes.find((tax) => tax.code === "IVA_8");
  if (!source || !dest) return null;

  const position = await tx.fiscalPosition.create({
    data: { id: createId(), organizationId, name: BORDER_FISCAL_POSITION },
    select: { id: true },
  });
  await tx.fiscalPositionTaxMap.create({
    data: {
      id: createId(),
      organizationId,
      fiscalPositionId: position.id,
      sourceTaxId: source.id,
      destTaxId: dest.id,
    },
  });
  return position.id;
}

/** What a branch needs to sell from its first minute: taxes, a register, ways to pay, a kitchen. */
export async function setUpNewBranch(
  client: AnyTransaction,
  branch: NewBranch,
): Promise<void> {
  const tx = client as SetupClient;
  const { organizationId, locationId, taxZone } = branch;
  await ensureTaxes(tx, organizationId);
  const defaultFiscalPositionId =
    taxZone === "BORDER_8" ? await ensureBorderFiscalPosition(tx, organizationId) : null;

  await tx.posTerminalConfig.create({
    data: {
      id: createId(),
      organizationId,
      locationId,
      name: "Caja principal",
      tipPresetBps: [1000, 1500, 2000],
      defaultFiscalPositionId,
    },
  });
  await tx.paymentMethodConfig.createMany({
    data: DEFAULT_PAYMENT_METHODS.map((method) => ({
      id: createId(),
      organizationId,
      locationId,
      ...method,
    })),
  });
  await tx.kitchenStation.create({
    data: { id: createId(), organizationId, locationId, name: "Cocina" },
  });
}
