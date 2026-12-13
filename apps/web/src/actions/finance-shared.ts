import { revalidatePath } from "next/cache";
import {
  AccountMoveState,
  AccountMoveType,
  AccountNormalSide,
  JournalType,
  LedgerAccountType,
  Prisma,
  createId,
  hasMemberPermission,
  type CfdiDocument,
  type ExpenseClaim,
  type FiscalConfig,
  type TenantTxClient,
} from "@dolphin/db";
import type { PosShiftCloseAccountingInput } from "@dolphin/domain";
import type {
  AccountMoveDto,
  CfdiDocumentDto,
  ExpenseClaimDto,
  FiscalConfigDto,
} from "@/components/finance/types";
import type { TenantSessionContext } from "@/lib/session";
import { mapOrderPaymentsToShiftInputs, type RawOrderPaymentForShift } from "@/schemas/cash";

export type FinanceActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function canManageFinanceContext(ctx: TenantSessionContext): boolean {
  return hasMemberPermission(ctx.memberRole, "canManageFinance");
}

interface SatAccountSeedRow {
  code: string;
  satGroupCode: string;
  name: string;
  accountType: LedgerAccountType;
  normalSide: AccountNormalSide;
}

const STANDARD_SAT_ACCOUNTS: readonly SatAccountSeedRow[] = [
  { code: "101.01.01", satGroupCode: "101.01", name: "Caja y efectivo", accountType: LedgerAccountType.ASSET_CASH, normalSide: AccountNormalSide.DEBIT },
  { code: "102.01.01", satGroupCode: "102.01", name: "Bancos nacionales", accountType: LedgerAccountType.ASSET_CASH, normalSide: AccountNormalSide.DEBIT },
  { code: "105.01.02", satGroupCode: "105.01", name: "Clientes nacionales (POS)", accountType: LedgerAccountType.ASSET_RECEIVABLE, normalSide: AccountNormalSide.DEBIT },
  { code: "115.02.01", satGroupCode: "115.02", name: "Materia prima", accountType: LedgerAccountType.ASSET_CURRENT, normalSide: AccountNormalSide.DEBIT },
  { code: "118.01.01", satGroupCode: "118.01", name: "IVA acreditable pagado", accountType: LedgerAccountType.ASSET_CURRENT, normalSide: AccountNormalSide.DEBIT },
  { code: "119.01.01", satGroupCode: "119.01", name: "IVA pendiente de pago", accountType: LedgerAccountType.ASSET_CURRENT, normalSide: AccountNormalSide.DEBIT },
  { code: "201.01.01", satGroupCode: "201.01", name: "Proveedores nacionales", accountType: LedgerAccountType.LIABILITY_PAYABLE, normalSide: AccountNormalSide.CREDIT },
  { code: "201.01.02", satGroupCode: "201.01", name: "Reembolso a empleados", accountType: LedgerAccountType.LIABILITY_CURRENT, normalSide: AccountNormalSide.CREDIT },
  { code: "205.02.01", satGroupCode: "205.02", name: "Acreedores diversos", accountType: LedgerAccountType.LIABILITY_PAYABLE, normalSide: AccountNormalSide.CREDIT },
  { code: "208.01.01", satGroupCode: "208.01", name: "IVA trasladado cobrado", accountType: LedgerAccountType.LIABILITY_CURRENT, normalSide: AccountNormalSide.CREDIT },
  { code: "208.02.01", satGroupCode: "208.02", name: "IEPS trasladado cobrado", accountType: LedgerAccountType.LIABILITY_CURRENT, normalSide: AccountNormalSide.CREDIT },
  { code: "210.01.01", satGroupCode: "210.01", name: "Provisión de sueldos y propinas por pagar", accountType: LedgerAccountType.LIABILITY_CURRENT, normalSide: AccountNormalSide.CREDIT },
  { code: "401.01.01", satGroupCode: "401.01", name: "Ventas y servicios gravados", accountType: LedgerAccountType.INCOME, normalSide: AccountNormalSide.CREDIT },
  { code: "402.01.01", satGroupCode: "402.01", name: "Devoluciones y descuentos sobre ventas", accountType: LedgerAccountType.INCOME_OTHER, normalSide: AccountNormalSide.DEBIT },
  { code: "403.01.01", satGroupCode: "403.01", name: "Otros ingresos y sobrante de caja", accountType: LedgerAccountType.INCOME_OTHER, normalSide: AccountNormalSide.CREDIT },
  { code: "501.01.01", satGroupCode: "501.01", name: "Costo de venta", accountType: LedgerAccountType.EXPENSE_COGS, normalSide: AccountNormalSide.DEBIT },
  { code: "601.54.01", satGroupCode: "601.54", name: "Limpieza y suministros", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
  { code: "601.56.01", satGroupCode: "601.56", name: "Mantenimiento y conservación", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
  { code: "601.83.01", satGroupCode: "601.83", name: "Gastos no deducibles (sin CFDI)", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
  { code: "601.84.01", satGroupCode: "601.84", name: "Otros gastos generales", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
  { code: "601.84.02", satGroupCode: "601.84", name: "Diferencia en caja (faltante)", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
];

interface StandardJournalRow {
  code: "VENT" | "COMP" | "CAJA" | "BANC";
  name: string;
  type: JournalType;
  sequencePrefix: string;
}

const STANDARD_JOURNALS: readonly StandardJournalRow[] = [
  { code: "VENT", name: "Diario de Ventas", type: JournalType.SALE, sequencePrefix: "VENT/2026/" },
  { code: "COMP", name: "Diario de Compras y Gastos", type: JournalType.PURCHASE, sequencePrefix: "COMP/2026/" },
  { code: "CAJA", name: "Diario de Caja Efectivo", type: JournalType.CASH, sequencePrefix: "CAJA/2026/" },
  { code: "BANC", name: "Diario de Bancos", type: JournalType.BANK, sequencePrefix: "BANC/2026/" },
];

export async function ensureSatAccountingReady(
  tx: TenantTxClient,
  organizationId: string,
): Promise<{
  accountByCode: Map<string, string>;
  journalByCode: Map<string, { id: string; sequencePrefix: string }>;
}> {
  const [existingAccounts, existingJournals] = await Promise.all([
    tx.ledgerAccount.findMany({
      select: { id: true, code: true },
    }),
    tx.journal.findMany({
      select: { id: true, code: true, sequencePrefix: true },
    }),
  ]);

  const accountByCode = new Map(existingAccounts.map((a) => [a.code, a.id]));
  const missingAccounts = STANDARD_SAT_ACCOUNTS.filter((a) => !accountByCode.has(a.code));
  if (missingAccounts.length > 0) {
    for (const acc of missingAccounts) {
      const created = await tx.ledgerAccount.create({
        data: {
          id: createId(),
          organizationId,
          code: acc.code,
          satGroupCode: acc.satGroupCode,
          name: acc.name,
          accountType: acc.accountType,
          normalSide: acc.normalSide,
          isActive: true,
        },
        select: { id: true, code: true },
      });
      accountByCode.set(created.code, created.id);
    }
  }

  const journalByCode = new Map(
    existingJournals.map((j) => [j.code, { id: j.id, sequencePrefix: j.sequencePrefix }]),
  );
  const missingJournals = STANDARD_JOURNALS.filter((j) => !journalByCode.has(j.code));
  if (missingJournals.length > 0) {
    for (const j of missingJournals) {
      const created = await tx.journal.create({
        data: {
          id: createId(),
          organizationId,
          locationId: null,
          code: j.code,
          name: j.name,
          type: j.type,
          sequencePrefix: j.sequencePrefix,
          nextSequence: 1,
          isActive: true,
        },
        select: { id: true, code: true, sequencePrefix: true },
      });
      journalByCode.set(created.code, {
        id: created.id,
        sequencePrefix: created.sequencePrefix,
      });
    }
  }

  return { accountByCode, journalByCode };
}

export async function allocateJournalMoveNumber(
  tx: TenantTxClient,
  journalId: string,
): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const journal = await tx.journal.update({
      where: { id: journalId },
      data: { nextSequence: { increment: 1 } },
      select: { sequencePrefix: true, nextSequence: true },
    });
    const issuedSeq = journal.nextSequence - 1;
    const candidate = `${journal.sequencePrefix}${String(issuedSeq).padStart(4, "0")}`;
    const collision = await tx.accountMove.findFirst({
      where: { moveNumber: candidate },
      select: { id: true },
    });
    if (!collision) {
      return candidate;
    }
  }
  return `POL/${Date.now()}/${createId().slice(0, 6)}`;
}

export async function writeFinanceAuditLog(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      actorUserId: ctx.actorUserId,
      actorEmployeeId: ctx.operator?.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? {},
    },
  });
}

export function revalidateFinancePaths(): void {
  revalidatePath("/app/finanzas");
  revalidatePath("/app");
}

export function serializeAccountMove(move: {
  id: string;
  moveNumber: string;
  ref: string | null;
  moveType: AccountMoveType;
  state: AccountMoveState;
  date: Date;
  amountUntaxedCents: number;
  amountTaxCents: number;
  amountTotalCents: number;
  posSessionId: string | null;
  notes: string | null;
  postedAt: Date | null;
  journal: { code: string; name: string; type: JournalType };
  lines: Array<{
    id: string;
    accountId: string;
    label: string;
    debitCents: number;
    creditCents: number;
    balanceCents: number;
    account: { code: string; name: string };
  }>;
}): AccountMoveDto {
  let totalDebitCents = 0;
  let totalCreditCents = 0;
  const lines = move.lines.map((line) => {
    totalDebitCents += line.debitCents;
    totalCreditCents += line.creditCents;
    return {
      id: line.id,
      accountId: line.accountId,
      accountCode: line.account.code,
      accountName: line.account.name,
      label: line.label,
      debitCents: line.debitCents,
      creditCents: line.creditCents,
      balanceCents: line.balanceCents,
    };
  });

  return {
    id: move.id,
    moveNumber: move.moveNumber,
    journalCode: move.journal.code,
    journalName: move.journal.name,
    journalType: move.journal.type,
    ref: move.ref,
    moveType: move.moveType,
    state: move.state,
    dateIso: move.date.toISOString(),
    amountUntaxedCents: move.amountUntaxedCents,
    amountTaxCents: move.amountTaxCents,
    amountTotalCents: move.amountTotalCents,
    totalDebitCents,
    totalCreditCents,
    isBalanced: lines.length > 0 && totalDebitCents === totalCreditCents,
    posSessionId: move.posSessionId,
    notes: move.notes,
    postedAtIso: move.postedAt ? move.postedAt.toISOString() : null,
    lines,
  };
}

export function serializeExpenseClaim(
  claim: ExpenseClaim & {
    employee: { fullName: string } | null;
    move: { moveNumber: string } | null;
  },
): ExpenseClaimDto {
  return {
    id: claim.id,
    categoryAccountCode: claim.categoryAccountCode,
    supplierName: claim.supplierName,
    supplierRfc: claim.supplierRfc,
    description: claim.description,
    expenseDateIso: claim.expenseDate.toISOString(),
    amountUntaxedCents: claim.amountUntaxedCents,
    taxCents: claim.taxCents,
    amountTotalCents: claim.amountTotalCents,
    paidBy: claim.paidBy,
    hasCfdi: claim.hasCfdi,
    cfdiUuid: claim.cfdiUuid,
    state: claim.state,
    employeeId: claim.employeeId,
    employeeName: claim.employee?.fullName ?? null,
    moveId: claim.moveId,
    moveNumber: claim.move?.moveNumber ?? null,
    createdAtIso: claim.createdAt.toISOString(),
  };
}

export function serializeFiscalConfig(config: FiscalConfig): FiscalConfigDto {
  return {
    id: config.id,
    rfc: config.rfc,
    legalName: config.legalName,
    regimenFiscal: config.regimenFiscal,
    expeditionZip: config.expeditionZip,
    pacProvider: config.pacProvider === "FACTURAMA" ? "FACTURAMA" : "SANDBOX",
    pacSandboxMode: config.pacSandboxMode,
    defaultSerie: config.defaultSerie,
    nextFolio: config.nextFolio,
    updatedAtIso: config.updatedAt.toISOString(),
  };
}

export function serializeCfdiDocument(
  doc: CfdiDocument & { _count?: { includedOrders: number } },
): CfdiDocumentDto {
  return {
    id: doc.id,
    isGlobalInvoice: doc.isGlobalInvoice,
    globalPeriodicity: doc.globalPeriodicity,
    globalMonth: doc.globalMonth,
    globalYear: doc.globalYear,
    includedOrdersCount: doc._count?.includedOrders ?? (doc.posOrderId ? 1 : 0),
    cfdiType: doc.cfdiType,
    serie: doc.serie,
    folio: doc.folio,
    issuerRfc: doc.issuerRfc,
    receiverRfc: doc.receiverRfc,
    receiverName: doc.receiverName,
    receiverZip: doc.receiverZip,
    receiverRegimen: doc.receiverRegimen,
    usoCfdi: doc.usoCfdi,
    formaPago: doc.formaPago,
    metodoPago: doc.metodoPago,
    subtotalCents: doc.subtotalCents,
    discountCents: doc.discountCents,
    totalTaxesCents: doc.totalTaxesCents,
    totalCents: doc.totalCents,
    pacProvider: doc.pacProvider,
    pacInvoiceId: doc.pacInvoiceId,
    satUuid: doc.satUuid,
    status: doc.status,
    cancellationReason: doc.cancellationReason,
    xmlPayload: doc.xmlPayload,
    lastPacError: doc.lastPacError,
    stampedAtIso: doc.stampedAt ? doc.stampedAt.toISOString() : null,
    createdAtIso: doc.createdAt.toISOString(),
  };
}

export function buildShiftAccountingInputFromDb(params: {
  sessionId: string;
  sessionCode: string;
  expectedCashCents: number;
  closingCashCents: number | null;
  closingDiffCents: number | null;
  payments: readonly RawOrderPaymentForShift[];
  ordersTaxCents: number;
}): PosShiftCloseAccountingInput {
  const mappedPayments = mapOrderPaymentsToShiftInputs(params.payments);
  let rawCash = 0;
  let rawCardBank = 0;
  let rawTips = 0;

  for (const p of mappedPayments) {
    const tip = p.tipCents ?? 0;
    const netAmount = p.amountCents + tip;
    if (p.method === "CASH" || p.method === "DELIVERY_PLATFORM_CASH") {
      rawCash += netAmount;
    } else {
      rawCardBank += netAmount;
    }
    rawTips += tip;
  }

  const cashCollectedCents = Math.max(0, rawCash);
  const cardBankCollectedCents = Math.max(0, rawCardBank);
  const totalCollectedCents = cashCollectedCents + cardBankCollectedCents;
  const tipsCents = Math.min(totalCollectedCents, Math.max(0, rawTips));
  const consumptionCents = Math.max(0, totalCollectedCents - tipsCents);
  const ivaCents = Math.min(consumptionCents, Math.max(0, params.ordersTaxCents));
  const netSalesCents = consumptionCents - ivaCents;

  const canUseCashCounts =
    params.expectedCashCents >= 0 &&
    params.closingCashCents !== null &&
    params.closingCashCents >= 0;

  return {
    shiftId: params.sessionId,
    shiftCode: params.sessionCode,
    netSalesCents,
    ivaCents,
    iepsCents: 0,
    cashCollectedCents,
    cardBankCollectedCents,
    tipsCents,
    ...(canUseCashCounts
      ? {
          expectedCashCents: params.expectedCashCents,
          actualCashCents: params.closingCashCents ?? params.expectedCashCents,
        }
      : {
          cashDiscrepancyCents: params.closingDiffCents ?? 0,
        }),
  };
}
