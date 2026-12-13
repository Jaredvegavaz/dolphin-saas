import { Cents, assertNonNegativeCents, normalizeZero } from "../money/index";
import type { JournalLine } from "./sat-accounts";

export interface PnlSummary {
  salesRevenueCents: Cents;
  otherIncomeCents: Cents;
  revenueCents: Cents;
  cogsCents: Cents;
  grossProfitCents: Cents;
  opexCents: Cents;
  deductibleOpexCents: Cents;
  nonDeductibleOpexCents: Cents;
  financialExpensesCents: Cents;
  operatingProfitCents: Cents;
  netProfitCents: Cents;
}

/**
 * Computes P&L (Estado de Resultados) in integer cents from SAT-coded journal lines:
 * - Revenue: 4xx & 702.xx (credit - debit)
 * - COGS: 5xx (debit - credit)
 * - OpEx: 6xx (debit - credit), separating 601.83.xx non-deductible
 * - Financial expenses: 701.xx (debit - credit)
 */
export function computePnlSummary(lines: readonly JournalLine[]): PnlSummary {
  let salesRevenueCents = 0;
  let otherIncomeCents = 0;
  let cogsCents = 0;
  let opexCents = 0;
  let nonDeductibleOpexCents = 0;
  let financialExpensesCents = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const code = line.accountCode.trim();
    const debit = assertNonNegativeCents(line.debitCents, `lines[${i}].debitCents`);
    const credit = assertNonNegativeCents(line.creditCents, `lines[${i}].creditCents`);

    if (code.startsWith("401.") || code.startsWith("402.")) {
      salesRevenueCents += credit - debit;
    } else if (code.startsWith("4") || code.startsWith("702.")) {
      otherIncomeCents += credit - debit;
    } else if (code.startsWith("5")) {
      cogsCents += debit - credit;
    } else if (code.startsWith("6")) {
      const expenseDelta = debit - credit;
      opexCents += expenseDelta;
      if (code.startsWith("601.83")) {
        nonDeductibleOpexCents += expenseDelta;
      }
    } else if (code.startsWith("701.")) {
      financialExpensesCents += debit - credit;
    }
  }

  const revenueCents = normalizeZero(salesRevenueCents + otherIncomeCents);
  const grossProfitCents = normalizeZero(revenueCents - cogsCents);
  const operatingProfitCents = normalizeZero(grossProfitCents - opexCents);
  const netProfitCents = normalizeZero(operatingProfitCents - financialExpensesCents);

  return {
    salesRevenueCents: normalizeZero(salesRevenueCents),
    otherIncomeCents: normalizeZero(otherIncomeCents),
    revenueCents,
    cogsCents: normalizeZero(cogsCents),
    grossProfitCents,
    opexCents: normalizeZero(opexCents),
    deductibleOpexCents: normalizeZero(opexCents - nonDeductibleOpexCents),
    nonDeductibleOpexCents: normalizeZero(nonDeductibleOpexCents),
    financialExpensesCents: normalizeZero(financialExpensesCents),
    operatingProfitCents,
    netProfitCents,
  };
}

export interface CashFlowSummary {
  cashInflowCents: Cents;
  cashOutflowCents: Cents;
  cashNetCents: Cents;
  bankInflowCents: Cents;
  bankOutflowCents: Cents;
  bankNetCents: Cents;
  totalInflowCents: Cents;
  totalOutflowCents: Cents;
  netCashFlowCents: Cents;
}

/**
 * Computes cash & bank inflows/outflows in integer cents from 101.xx (Caja) and 102.xx (Bancos).
 */
export function computeCashFlowSummary(lines: readonly JournalLine[]): CashFlowSummary {
  let cashInflowCents = 0;
  let cashOutflowCents = 0;
  let bankInflowCents = 0;
  let bankOutflowCents = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const code = line.accountCode.trim();
    const debit = assertNonNegativeCents(line.debitCents, `lines[${i}].debitCents`);
    const credit = assertNonNegativeCents(line.creditCents, `lines[${i}].creditCents`);

    if (code.startsWith("101.")) {
      cashInflowCents += debit;
      cashOutflowCents += credit;
    } else if (code.startsWith("102.")) {
      bankInflowCents += debit;
      bankOutflowCents += credit;
    }
  }

  const totalInflowCents = normalizeZero(cashInflowCents + bankInflowCents);
  const totalOutflowCents = normalizeZero(cashOutflowCents + bankOutflowCents);

  return {
    cashInflowCents: normalizeZero(cashInflowCents),
    cashOutflowCents: normalizeZero(cashOutflowCents),
    cashNetCents: normalizeZero(cashInflowCents - cashOutflowCents),
    bankInflowCents: normalizeZero(bankInflowCents),
    bankOutflowCents: normalizeZero(bankOutflowCents),
    bankNetCents: normalizeZero(bankInflowCents - bankOutflowCents),
    totalInflowCents,
    totalOutflowCents,
    netCashFlowCents: normalizeZero(totalInflowCents - totalOutflowCents),
  };
}
