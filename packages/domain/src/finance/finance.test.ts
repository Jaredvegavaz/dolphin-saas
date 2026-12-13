import { describe, expect, it } from "vitest";
import {
  AccountingError,
  SAT_ACCOUNTS,
  assertBalancedJournalLines,
  buildExpenseEntry,
  buildPosShiftCloseEntries,
  computeCashFlowSummary,
  computePnlSummary,
  type JournalLine,
} from "../index";

describe("finance/accounting SAT Mexico engine", () => {
  describe("assertBalancedJournalLines", () => {
    it("accepts balanced non-negative journal lines and returns totals", () => {
      const result = assertBalancedJournalLines([
        { accountCode: "101.01.01", debitCents: 11600, creditCents: 0 },
        { accountCode: "401.01.01", debitCents: 0, creditCents: 10000 },
        { accountCode: "208.01.01", debitCents: 0, creditCents: 1600 },
      ]);
      expect(result).toEqual({
        totalDebitCents: 11600,
        totalCreditCents: 11600,
        lineCount: 3,
      });
    });

    it("rejects empty, negative, dual-sided, or unbalanced lines", () => {
      expect(() => assertBalancedJournalLines([])).toThrow(AccountingError);
      expect(() =>
        assertBalancedJournalLines([
          { accountCode: "101.01.01", debitCents: -100, creditCents: 0 },
        ])
      ).toThrow(/Negative cents/);
      expect(() =>
        assertBalancedJournalLines([
          { accountCode: "101.01.01", debitCents: 100, creditCents: 100 },
        ])
      ).toThrow(/cargo y abono simultáneos/);
      expect(() =>
        assertBalancedJournalLines([
          { accountCode: "101.01.01", debitCents: 1000, creditCents: 0 },
          { accountCode: "401.01.01", debitCents: 0, creditCents: 999 },
        ])
      ).toThrow(/descuadrada/);
    });
  });

  describe("buildPosShiftCloseEntries", () => {
    it("generates balanced SAT entries for POS sales, taxes, and cash/bank settlement", () => {
      const res = buildPosShiftCloseEntries({
        shiftId: "shift_01",
        shiftCode: "T-001",
        netSalesCents: 100000,
        ivaCents: 16000,
        iepsCents: 4000,
        cashCollectedCents: 45000,
        cardBankCollectedCents: 75000,
      });

      expect(res.entries).toHaveLength(2);
      expect(res.entries[0]!.entryType).toBe("POS_SALES");
      expect(res.entries[0]!.lines).toEqual([
        expect.objectContaining({ accountCode: "105.01.02", debitCents: 120000, creditCents: 0 }),
        expect.objectContaining({ accountCode: "401.01.01", debitCents: 0, creditCents: 100000 }),
        expect.objectContaining({ accountCode: "208.01.01", debitCents: 0, creditCents: 16000 }),
        expect.objectContaining({ accountCode: "208.02.01", debitCents: 0, creditCents: 4000 }),
      ]);

      expect(res.entries[1]!.entryType).toBe("POS_SETTLEMENT");
      expect(res.entries[1]!.lines).toEqual([
        expect.objectContaining({ accountCode: "101.01.01", debitCents: 45000, creditCents: 0 }),
        expect.objectContaining({ accountCode: "102.01.01", debitCents: 75000, creditCents: 0 }),
        expect.objectContaining({ accountCode: "105.01.02", debitCents: 0, creditCents: 120000 }),
      ]);

      expect(() => assertBalancedJournalLines(res.lines)).not.toThrow();
    });

    it("posts cash shortage to 601.84.02 and cash overage to 403.01.01", () => {
      const shortage = buildPosShiftCloseEntries({
        shiftId: "shift_short",
        netSalesCents: 50000,
        ivaCents: 8000,
        cashCollectedCents: 58000,
        cardBankCollectedCents: 0,
        expectedCashCents: 68000,
        actualCashCents: 66500,
      });
      expect(shortage.summary.cashDiscrepancyCents).toBe(-1500);
      expect(shortage.entries).toHaveLength(3);
      expect(shortage.entries[2]!.lines).toEqual([
        expect.objectContaining({ accountCode: "601.84.02", debitCents: 1500, creditCents: 0 }),
        expect.objectContaining({ accountCode: "101.01.01", debitCents: 0, creditCents: 1500 }),
      ]);

      const overage = buildPosShiftCloseEntries({
        shiftId: "shift_over",
        netSalesCents: 50000,
        ivaCents: 8000,
        cashCollectedCents: 58000,
        cardBankCollectedCents: 0,
        cashDiscrepancyCents: 900,
      });
      expect(overage.entries[2]!.lines).toEqual([
        expect.objectContaining({ accountCode: "101.01.01", debitCents: 900, creditCents: 0 }),
        expect.objectContaining({ accountCode: "403.01.01", debitCents: 0, creditCents: 900 }),
      ]);
    });

    it("supports tips settlement and rejects mismatched payment reconciliation", () => {
      const withTips = buildPosShiftCloseEntries({
        shiftId: "shift_tips",
        netSalesCents: 20000,
        ivaCents: 3200,
        cashCollectedCents: 10000,
        cardBankCollectedCents: 16200,
        tipsCents: 3000,
      });
      expect(withTips.entries[1]!.lines.at(-1)).toMatchObject({
        accountCode: SAT_ACCOUNTS.SALARIES_AND_TIPS_PAYABLE.code,
        creditCents: 3000,
      });

      expect(() =>
        buildPosShiftCloseEntries({
          shiftId: "bad",
          netSalesCents: 10000,
          ivaCents: 1600,
          cashCollectedCents: 10000,
          cardBankCollectedCents: 0,
        })
      ).toThrow(/no coincide/);
    });
  });

  describe("buildExpenseEntry", () => {
    it("posts deductible expense with 119.01.01 IVA across all three payment sources", () => {
      const cashExp = buildExpenseEntry({
        reference: "G-01",
        description: "Insumos limpieza",
        subtotalCents: 10000,
        ivaCents: 1600,
        isDeductible: true,
        expenseAccountCode: "601.54.01",
        paymentSource: "CASH_DRAWER",
      });
      expect(cashExp.lines).toEqual([
        expect.objectContaining({ accountCode: "601.54.01", debitCents: 10000, creditCents: 0 }),
        expect.objectContaining({ accountCode: "119.01.01", debitCents: 1600, creditCents: 0 }),
        expect.objectContaining({ accountCode: "101.01.01", debitCents: 0, creditCents: 11600 }),
      ]);

      const bankExp = buildExpenseEntry({
        reference: "G-02",
        description: "Recibo CFE",
        subtotalCents: 50000,
        ivaCents: 8000,
        isDeductible: true,
        expenseAccountCode: "601.52.01",
        paymentSource: "BANK",
      });
      expect(bankExp.lines.at(-1)).toMatchObject({
        accountCode: "102.01.01",
        creditCents: 58000,
      });

      const reimbExp = buildExpenseEntry({
        reference: "G-03",
        description: "Gasolina gerente",
        subtotalCents: 20000,
        ivaCents: 3200,
        isDeductible: true,
        expenseAccountCode: "601.48.01",
        paymentSource: "EMPLOYEE_REIMBURSEMENT",
      });
      expect(reimbExp.lines.at(-1)).toMatchObject({
        accountCode: "201.01.02",
        creditCents: 23200,
      });
    });

    it("posts non-deductible expense gross total to 601.83.01 without creditable IVA", () => {
      const nonDed = buildExpenseEntry({
        reference: "G-04",
        description: "Hielo tiendita sin factura",
        subtotalCents: 5000,
        ivaCents: 800,
        isDeductible: false,
        paymentSource: "CASH_DRAWER",
      });
      expect(nonDed.lines).toEqual([
        expect.objectContaining({ accountCode: "601.83.01", debitCents: 5800, creditCents: 0 }),
        expect.objectContaining({ accountCode: "101.01.01", debitCents: 0, creditCents: 5800 }),
      ]);
    });
  });

  describe("computePnlSummary & computeCashFlowSummary", () => {
    it("computes revenue, COGS, OpEx, net profit, and cash/bank flow in integer cents", () => {
      const shift = buildPosShiftCloseEntries({
        shiftId: "s1",
        netSalesCents: 200000,
        ivaCents: 32000,
        cashCollectedCents: 100000,
        cardBankCollectedCents: 132000,
        cashDiscrepancyCents: -1000,
      });
      const cleaning = buildExpenseEntry({
        reference: "E1",
        description: "Limpieza",
        subtotalCents: 10000,
        ivaCents: 1600,
        isDeductible: true,
        expenseAccountCode: "601.54.01",
        paymentSource: "CASH_DRAWER",
      });
      const nonDed = buildExpenseEntry({
        reference: "E2",
        description: "Propinas mensajero sin CFDI",
        subtotalCents: 3000,
        isDeductible: false,
        paymentSource: "EMPLOYEE_REIMBURSEMENT",
      });
      const cogsAndFees: JournalLine[] = [
        { accountCode: "501.01.01", debitCents: 65000, creditCents: 0 },
        { accountCode: "115.01.01", debitCents: 0, creditCents: 65000 },
        { accountCode: "701.10.01", debitCents: 2500, creditCents: 0 },
        { accountCode: "102.01.01", debitCents: 0, creditCents: 2500 },
      ];

      const allLines = [...shift.lines, ...cleaning.lines, ...nonDed.lines, ...cogsAndFees];

      expect(computePnlSummary(allLines)).toEqual({
        salesRevenueCents: 200000,
        otherIncomeCents: 0,
        revenueCents: 200000,
        cogsCents: 65000,
        grossProfitCents: 135000,
        opexCents: 14000, // 1000 shortage + 10000 cleaning + 3000 non-deductible
        deductibleOpexCents: 11000,
        nonDeductibleOpexCents: 3000,
        financialExpensesCents: 2500,
        operatingProfitCents: 121000,
        netProfitCents: 118500,
      });

      expect(computeCashFlowSummary(allLines)).toEqual({
        cashInflowCents: 100000,
        cashOutflowCents: 12600, // 1000 shortage + 11600 cleaning (E2 unpaid reimbursement excluded)
        cashNetCents: 87400,
        bankInflowCents: 132000,
        bankOutflowCents: 2500,
        bankNetCents: 129500,
        totalInflowCents: 232000,
        totalOutflowCents: 15100,
        netCashFlowCents: 216900,
      });
    });
  });
});
