import {
  EmployeePosRole,
  hasMemberPermission,
  hasPosPermission,
  OrderPaymentStatus,
  PosOrderState,
  Prisma,
  type TenantTxClient,
} from "@dolphin/db";
import type { ExpectedCashSummary, ShiftDiscrepancyResult } from "@dolphin/domain";
import type { CashShiftTicketData } from "@dolphin/printing";
import { verifyEmployeePin } from "@/lib/operator-pin";
import type { TenantSessionContext } from "@/lib/session";
import {
  computeCashSessionSummary,
  type DenominationCounts,
  type RawOrderPaymentForShift,
} from "@/schemas/cash";
import { expectedTerminalCents } from "./closing-summary";

export function resolveCashAuthority(ctx: TenantSessionContext): {
  canOperateCash: boolean;
  isManager: boolean;
} {
  if (ctx.operator) {
    return {
      canOperateCash:
        hasPosPermission(ctx.operator.posRole, "canSettlePayments") ||
        hasPosPermission(ctx.operator.posRole, "canOpenCloseShift"),
      isManager: hasPosPermission(ctx.operator.posRole, "canOpenCloseShift"),
    };
  }
  return {
    canOperateCash:
      hasMemberPermission(ctx.memberRole, "canSettlePayments") ||
      hasMemberPermission(ctx.memberRole, "canOpenCloseShift"),
    isManager: hasMemberPermission(ctx.memberRole, "canOpenCloseShift"),
  };
}

export async function verifyManagerPinOverride(
  tx: TenantTxClient,
  pin: string,
  locationId: string,
): Promise<{ id: string; fullName: string } | null> {
  const managers = await tx.employee.findMany({
    where: {
      isActive: true,
      posRole: EmployeePosRole.MANAGER,
      pinHash: { not: null },
    },
    select: {
      id: true,
      fullName: true,
      locationId: true,
      pinHash: true,
    },
  });

  const prioritized = [...managers].sort((a, b) => {
    const aLocal = a.locationId === locationId ? 0 : 1;
    const bLocal = b.locationId === locationId ? 0 : 1;
    return aLocal - bLocal;
  });

  for (const manager of prioritized) {
    if (!manager.pinHash) continue;
    if (await verifyEmployeePin(manager.pinHash, pin)) {
      return { id: manager.id, fullName: manager.fullName };
    }
  }
  return null;
}

export async function computeSessionSummaryFromTx(
  tx: Pick<TenantTxClient, "orderPayment" | "cashMovement">,
  sessionId: string,
  openingCashCents: number,
): Promise<ExpectedCashSummary> {
  const [payments, movements] = await Promise.all([
    tx.orderPayment.findMany({
      where: {
        sessionId,
        status: OrderPaymentStatus.DONE,
        order: { state: { not: PosOrderState.CANCELLED } },
      },
      select: {
        orderId: true,
        amountCents: true,
        tipCents: true,
        isChange: true,
        paymentMethod: { select: { bucket: true } },
        order: {
          select: {
            subtotalExclCents: true,
            taxCents: true,
            discountCents: true,
            tipCents: true,
            roundingDiffCents: true,
            totalCents: true,
          },
        },
      },
    }),
    tx.cashMovement.findMany({
      where: { sessionId },
      select: { id: true, type: true, amountCents: true, reason: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const rawPayments: RawOrderPaymentForShift[] = payments.map((p) => ({
    orderId: p.orderId,
    orderSubtotalExclCents: p.order.subtotalExclCents,
    orderTaxCents: p.order.taxCents,
    orderDiscountCents: p.order.discountCents,
    orderTipCents: p.order.tipCents,
    orderRoundingDiffCents: p.order.roundingDiffCents,
    orderTotalCents: p.order.totalCents,
    bucket: p.paymentMethod.bucket,
    amountCents: p.amountCents,
    tipCents: p.tipCents,
    isChange: p.isChange,
  }));

  return computeCashSessionSummary({
    openingCashCents,
    payments: rawPayments,
    movements,
  });
}

export function buildShiftTicketData(input: {
  businessName: string;
  branchName: string;
  terminalName: string;
  shiftId: string;
  shiftCode: string;
  openedBy: string;
  closedBy: string | null;
  openedAt: Date;
  closedAt: Date | null;
  timeZone: string;
  summary: ExpectedCashSummary;
  expectedCashCents: number;
  actualCashCents: number | null;
  differenceCents: number | null;
  discrepancyStatus?: string;
  notes?: string | null;
  footerText?: string | null;
}): CashShiftTicketData {
  const { summary } = input;
  return {
    businessName: input.businessName,
    branchName: input.branchName,
    terminalName: input.terminalName,
    shiftId: input.shiftId,
    shiftCode: input.shiftCode,
    openedBy: input.openedBy,
    closedBy: input.closedBy,
    openedAt: input.openedAt,
    closedAt: input.closedAt,
    timeZone: input.timeZone,
    initialCashCents: summary.initialCashCents,
    salesBreakdown: {
      cashCents: summary.cashCents,
      cardCents: summary.cardCents,
      transferCents: summary.transferCents,
      walletMpCents: summary.walletMpCents,
      deliveryPlatformPrepaidCents: summary.deliveryPlatformPrepaidCents,
      deliveryPlatformCashCents: summary.deliveryPlatformCashCents,
      totalSalesCents: summary.totalSalesCents,
    },
    movements: {
      incomeCents: summary.incomeMovementsCents,
      expenseCents: summary.expenseMovementsCents,
      netCents: summary.netMovementsCents,
    },
    tips: {
      cashTipsCents: summary.cashTipsCents,
      cardTipsCents: summary.cardTipsCents,
      transferTipsCents: summary.transferTipsCents,
      walletMpTipsCents: summary.walletMpTipsCents,
      totalTipsCents: summary.totalTipsCents,
    },
    expectedCashCents: input.expectedCashCents,
    actualCashCents: input.actualCashCents,
    differenceCents: input.differenceCents,
    discrepancyStatus: input.discrepancyStatus,
    notes: input.notes,
    footerText: input.footerText,
  };
}

export function buildClosingSummaryJson(input: {
  summary: ExpectedCashSummary;
  closingCashCents: number;
  discrepancy: ShiftDiscrepancyResult;
  ordersCount: number;
  denominationCounts?: DenominationCounts;
  authorizedByEmployeeId: string | null;
  ticketText: string;
  /** What the card terminal says it charged, when the person wrote it. */
  terminalReportCents: number | null;
}): Prisma.InputJsonValue {
  const { summary, discrepancy } = input;
  return {
    openingCashCents: summary.initialCashCents,
    expectedCashCents: summary.expectedCashCents,
    closingCashCents: input.closingCashCents,
    differenceCents: discrepancy.differenceCents,
    discrepancyStatus: discrepancy.status,
    discrepancyLabel: discrepancy.label,
    totalSalesCents: summary.totalSalesCents,
    totalTipsCents: summary.totalTipsCents,
    incomeMovementsCents: summary.incomeMovementsCents,
    expenseMovementsCents: summary.expenseMovementsCents,
    netMovementsCents: summary.netMovementsCents,
    ordersCount: input.ordersCount,
    terminalReportCents: input.terminalReportCents,
    terminalExpectedCents: expectedTerminalCents(summary),
    byBucket: {
      CASH: {
        salesCents: summary.byBucket.CASH.salesCents,
        tipsCents: summary.byBucket.CASH.tipsCents,
      },
      CARD: {
        salesCents: summary.byBucket.CARD.salesCents,
        tipsCents: summary.byBucket.CARD.tipsCents,
      },
      TRANSFER: {
        salesCents: summary.byBucket.TRANSFER.salesCents,
        tipsCents: summary.byBucket.TRANSFER.tipsCents,
      },
      WALLET_MP: {
        salesCents: summary.byBucket.WALLET_MP.salesCents,
        tipsCents: summary.byBucket.WALLET_MP.tipsCents,
      },
      DELIVERY_PLATFORM_PREPAID: {
        salesCents: summary.byBucket.DELIVERY_PLATFORM_PREPAID.salesCents,
        tipsCents: summary.byBucket.DELIVERY_PLATFORM_PREPAID.tipsCents,
      },
      DELIVERY_PLATFORM_CASH: {
        salesCents: summary.byBucket.DELIVERY_PLATFORM_CASH.salesCents,
        tipsCents: summary.byBucket.DELIVERY_PLATFORM_CASH.tipsCents,
      },
    },
    denominationCounts: input.denominationCounts ?? null,
    authorizedByEmployeeId: input.authorizedByEmployeeId,
    ticketText: input.ticketText,
  };
}

export function isUniqueConstraintError(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}
