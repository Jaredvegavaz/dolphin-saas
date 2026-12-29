"use server";

import {
  AccountMoveState,
  CfdiStatus,
  OrderPaymentStatus,
  PosOrderState,
  PosSessionState,
  getTenantDb,
  withTenantTransaction,
} from "@dolphin/db";
import {
  computeCashFlowSummary,
  computePnlSummary,
  type JournalLine,
} from "@dolphin/domain";
import type {
  EligibleGlobalOrderDto,
  FinanceOverviewDto,
  FinanceWorkspaceData,
  LedgerAccountSummaryDto,
  PendingPosShiftDto,
} from "@/components/finance/types";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import {
  financeDateRangeSchema,
  resolveFinanceDateRange,
  type FinanceDateRangeKey,
} from "@/schemas/finance";
import {
  canManageFinanceContext,
  serializeAccountMove,
  serializeCfdiDocument,
  serializeExpenseClaim,
  serializeFiscalConfig,
  type FinanceActionResult,
} from "./finance-shared";

async function computeOverviewForRange(
  ctx: TenantSessionContext,
  range: FinanceDateRangeKey,
): Promise<FinanceOverviewDto> {
  const db = getTenantDb(ctx.tenantCtx);
  const { start, end, startDateStr, endDateStr } = resolveFinanceDateRange(
    range,
    ctx.location.timezone,
  );

  const [accounts, moveLines, postedMovesCount, paidOrders] = await Promise.all([
    db.ledgerAccount.findMany({
      where: { isActive: true },
      orderBy: [{ code: "asc" }],
      select: {
        id: true,
        code: true,
        satGroupCode: true,
        name: true,
        accountType: true,
        normalSide: true,
      },
    }),
    db.accountMoveLine.findMany({
      where: {
        locationId: ctx.location.id,
        move: {
          state: AccountMoveState.POSTED,
          date: { gte: start, lte: end },
        },
      },
      select: {
        accountId: true,
        label: true,
        debitCents: true,
        creditCents: true,
        account: { select: { code: true, name: true } },
      },
    }),
    db.accountMove.count({
      where: {
        locationId: ctx.location.id,
        state: AccountMoveState.POSTED,
        date: { gte: start, lte: end },
      },
    }),
    db.posOrder.findMany({
      where: {
        locationId: ctx.location.id,
        state: { in: [PosOrderState.PAID, PosOrderState.POSTED] },
        OR: [
          { paidAt: { gte: start, lte: end } },
          { paidAt: null, createdAt: { gte: start, lte: end } },
        ],
      },
      select: {
        isRefund: true,
        subtotalExclCents: true,
        taxCents: true,
        tipCents: true,
        totalCents: true,
      },
    }),
  ]);

  const journalLines: JournalLine[] = [];
  const accountTotals = new Map<string, { debit: number; credit: number }>();

  for (const line of moveLines) {
    journalLines.push({
      accountCode: line.account.code,
      accountName: line.account.name,
      debitCents: line.debitCents,
      creditCents: line.creditCents,
      description: line.label,
    });

    const prev = accountTotals.get(line.accountId) ?? { debit: 0, credit: 0 };
    prev.debit += line.debitCents;
    prev.credit += line.creditCents;
    accountTotals.set(line.accountId, prev);
  }

  const pnl = computePnlSummary(journalLines);
  const cashFlow = computeCashFlowSummary(journalLines);

  let ordersCount = 0;
  let subtotalExclCents = 0;
  let taxCents = 0;
  let tipCents = 0;
  let totalCents = 0;
  let refundsCount = 0;
  let refundsTotalCents = 0;

  for (const order of paidOrders) {
    if (order.isRefund) {
      refundsCount += 1;
      refundsTotalCents += Math.abs(order.totalCents);
      continue;
    }
    ordersCount += 1;
    subtotalExclCents += order.subtotalExclCents;
    taxCents += order.taxCents;
    tipCents += order.tipCents;
    totalCents += order.totalCents;
  }

  const accountSummaries: LedgerAccountSummaryDto[] = accounts.map((acc) => {
    const totals = accountTotals.get(acc.id) ?? { debit: 0, credit: 0 };
    const netCents =
      acc.normalSide === "DEBIT"
        ? totals.debit - totals.credit
        : totals.credit - totals.debit;
    return {
      id: acc.id,
      code: acc.code,
      satGroupCode: acc.satGroupCode,
      name: acc.name,
      accountType: acc.accountType,
      normalSide: acc.normalSide,
      periodDebitCents: totals.debit,
      periodCreditCents: totals.credit,
      periodNetCents: netCents,
    };
  });

  return {
    range,
    startDateStr,
    endDateStr,
    pnl,
    cashFlow,
    posSummary: {
      ordersCount,
      subtotalExclCents,
      taxCents,
      tipCents,
      totalCents,
      refundsCount,
      refundsTotalCents,
    },
    accounts: accountSummaries,
    postedMovesCount,
  };
}

export async function loadFinanceWorkspaceData(
  range: FinanceDateRangeKey = "month",
): Promise<FinanceWorkspaceData> {
  // Exposed as a server action by the file's "use server": never trust a
  // caller-supplied context. Re-derive it from the signed session so one
  // restaurant cannot read another's data by forging the argument.
  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    throw new Error("FORBIDDEN: canManageFinance required");
  }

  const db = getTenantDb(ctx.tenantCtx);

  const [
    overview,
    moves,
    closedSessionsWithoutMove,
    expenses,
    employees,
    fiscalConfig,
    eligibleOrders,
    cfdis,
  ] = await Promise.all([
    computeOverviewForRange(ctx, range),
    db.accountMove.findMany({
      where: { locationId: ctx.location.id },
      include: {
        journal: { select: { code: true, name: true, type: true } },
        lines: {
          include: { account: { select: { code: true, name: true } } },
          orderBy: [{ debitCents: "desc" }, { id: "asc" }],
        },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 150,
    }),
    db.posSession.findMany({
      where: {
        locationId: ctx.location.id,
        state: PosSessionState.CLOSED,
        accountMoves: { none: {} },
      },
      include: {
        terminalConfig: { select: { name: true } },
        orders: {
          where: {
            state: { in: [PosOrderState.PAID, PosOrderState.POSTED] },
            isRefund: false,
          },
          select: { totalCents: true },
        },
      },
      orderBy: [{ closedAt: "desc" }, { openedAt: "desc" }],
      take: 25,
    }),
    db.expenseClaim.findMany({
      where: { locationId: ctx.location.id },
      include: {
        employee: { select: { fullName: true } },
        move: { select: { moveNumber: true } },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      take: 150,
    }),
    db.employee.findMany({
      where: { locationId: ctx.location.id, isActive: true },
      select: { id: true, fullName: true, badgeCode: true },
      orderBy: { fullName: "asc" },
    }),
    db.fiscalConfig.findFirst(),
    db.posOrder.findMany({
      where: {
        locationId: ctx.location.id,
        state: { in: [PosOrderState.PAID, PosOrderState.POSTED] },
        isRefund: false,
        totalCents: { gt: 0 },
        cfdiGlobalIncludedOrder: { is: null },
        cfdiDocuments: {
          none: {
            status: {
              in: [CfdiStatus.STAMPED, CfdiStatus.STAMPING, CfdiStatus.CANCELLING],
            },
          },
        },
        OR: [
          { selfInvoiceToken: { is: null } },
          { selfInvoiceToken: { is: { claimedCfdiId: null } } },
          {
            selfInvoiceToken: {
              is: { claimedCfdi: { status: CfdiStatus.CANCELLED } },
            },
          },
        ],
      },
      include: {
        payments: {
          where: { status: OrderPaymentStatus.DONE, isChange: false },
          select: {
            amountCents: true,
            paymentMethod: { select: { satFormaPagoCode: true } },
          },
        },
      },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 250,
    }),
    db.cfdiDocument.findMany({
      where: { locationId: ctx.location.id },
      include: { _count: { select: { includedOrders: true } } },
      orderBy: [{ createdAt: "desc" }],
      take: 150,
    }),
  ]);

  const pendingShifts: PendingPosShiftDto[] = closedSessionsWithoutMove.map((s) => ({
    id: s.id,
    code: s.code,
    terminalName: s.terminalConfig.name,
    openedAtIso: s.openedAt.toISOString(),
    closedAtIso: s.closedAt ? s.closedAt.toISOString() : null,
    ordersCount: s.orders.length,
    totalSalesCents: s.orders.reduce((sum, o) => sum + o.totalCents, 0),
    closingDiffCents: s.closingDiffCents ?? 0,
  }));

  const eligibleGlobalOrders: EligibleGlobalOrderDto[] = eligibleOrders.map((o) => {
    const primaryPayment = o.payments[0];
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      ticketCode: o.ticketCode,
      paidAtIso: (o.paidAt ?? o.createdAt).toISOString(),
      subtotalExclCents: o.subtotalExclCents,
      taxCents: o.taxCents,
      totalCents: o.subtotalExclCents + o.taxCents,
      formaPagoCode: primaryPayment?.paymentMethod.satFormaPagoCode ?? "01",
    };
  });

  return {
    activeLocation: {
      id: ctx.location.id,
      name: ctx.location.name,
      timezone: ctx.location.timezone,
      postalCode: ctx.location.postalCode,
      taxZone: ctx.location.taxZone,
    },
    organizationFiscalHint: {
      rfc: ctx.organization.rfc,
      legalName: ctx.organization.legalName,
      regimenFiscal: ctx.organization.regimenFiscal,
    },
    overview,
    moves: moves.map(serializeAccountMove),
    // An empty shift has nothing to add up, so it is never pending.
    pendingShifts: pendingShifts.filter(
      (shift) => shift.ordersCount > 0 || shift.closingDiffCents !== 0,
    ),
    expenses: expenses.map(serializeExpenseClaim),
    employees,
    fiscalConfig: fiscalConfig ? serializeFiscalConfig(fiscalConfig) : null,
    eligibleGlobalOrders,
    cfdis: cfdis.map(serializeCfdiDocument),
    serverNowIso: new Date().toISOString(),
  };
}

export async function getFinanceOverviewAction(
  rawRange: FinanceDateRangeKey,
): Promise<FinanceActionResult<FinanceOverviewDto>> {
  const parsed = financeDateRangeSchema.safeParse(rawRange);
  if (!parsed.success) {
    return { ok: false, error: "Rango de fechas inválido" };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return {
      ok: false,
      error: "No cuentas con permiso para consultar información financiera",
    };
  }

  try {
    const overview = await withTenantTransaction(ctx.tenantCtx, async () =>
      computeOverviewForRange(ctx, parsed.data),
    );
    return { ok: true, data: overview };
  } catch {
    return { ok: false, error: "No pudimos recalcular el resumen financiero" };
  }
}
