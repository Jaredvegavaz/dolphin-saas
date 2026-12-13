import { Cents, assertCents, assertNonNegativeCents, normalizeZero } from "../money/index";
import {
  AccountingError,
  JournalEntry,
  JournalLine,
  SAT_ACCOUNTS,
  buildVerifiedEntry,
  makeJournalLine,
} from "./sat-accounts";

export * from "./sat-accounts";
export * from "./accounting-expenses";
export * from "./accounting-reports";

export interface PosShiftCloseAccountingInput {
  shiftId: string;
  shiftCode?: string;
  netSalesCents: Cents;
  ivaCents: Cents;
  iepsCents?: Cents;
  cashCollectedCents: Cents;
  cardBankCollectedCents: Cents;
  tipsCents?: Cents;
  tipsAccountCode?: string;
  expectedCashCents?: Cents;
  actualCashCents?: Cents;
  cashDiscrepancyCents?: Cents;
}

export interface PosShiftCloseEntriesResult {
  shiftId: string;
  entries: JournalEntry[];
  lines: JournalLine[];
  summary: {
    totalSalesCents: Cents;
    netSalesCents: Cents;
    ivaCents: Cents;
    iepsCents: Cents;
    cashCollectedCents: Cents;
    cardBankCollectedCents: Cents;
    tipsCents: Cents;
    cashDiscrepancyCents: Cents;
  };
}

function resolveShiftDiscrepancyCents(input: PosShiftCloseAccountingInput): Cents {
  const hasExpected = input.expectedCashCents !== undefined;
  const hasActual = input.actualCashCents !== undefined;
  if (hasExpected !== hasActual) {
    throw new AccountingError("expectedCashCents y actualCashCents deben proporcionarse juntos");
  }
  if (hasExpected && hasActual) {
    const expected = assertNonNegativeCents(input.expectedCashCents!, "expectedCashCents");
    const actual = assertNonNegativeCents(input.actualCashCents!, "actualCashCents");
    const computed = normalizeZero(actual - expected);
    if (
      input.cashDiscrepancyCents !== undefined &&
      assertCents(input.cashDiscrepancyCents, "cashDiscrepancyCents") !== computed
    ) {
      throw new AccountingError(
        `cashDiscrepancyCents (${input.cashDiscrepancyCents}) no coincide con actual - expected (${computed})`
      );
    }
    return computed;
  }
  return input.cashDiscrepancyCents !== undefined
    ? assertCents(input.cashDiscrepancyCents, "cashDiscrepancyCents")
    : 0;
}

/**
 * Generates SAT Mexico journal entries for closing a POS shift:
 * 1) Sales recognition: 105.01.02 -> 401.01.01 + 208.01.01 (IVA) + 208.02.01 (IEPS)
 * 2) Payment settlement: 101.01.01 (cash) + 102.01.01 (card/bank) -> 105.01.02 (+ tips if any)
 * 3) Cash discrepancy: shortage (601.84.02 -> 101.01.01) or overage (101.01.01 -> 403.01.01)
 */
export function buildPosShiftCloseEntries(
  input: PosShiftCloseAccountingInput
): PosShiftCloseEntriesResult {
  const shiftId = input.shiftId.trim();
  if (!shiftId) {
    throw new AccountingError("shiftId es obligatorio");
  }
  const ref = input.shiftCode?.trim() || shiftId;

  const netSalesCents = assertNonNegativeCents(input.netSalesCents, "netSalesCents");
  const ivaCents = assertNonNegativeCents(input.ivaCents, "ivaCents");
  const iepsCents = assertNonNegativeCents(input.iepsCents ?? 0, "iepsCents");
  const cashCollectedCents = assertNonNegativeCents(
    input.cashCollectedCents,
    "cashCollectedCents"
  );
  const cardBankCollectedCents = assertNonNegativeCents(
    input.cardBankCollectedCents,
    "cardBankCollectedCents"
  );
  const tipsCents = assertNonNegativeCents(input.tipsCents ?? 0, "tipsCents");
  const cashDiscrepancyCents = resolveShiftDiscrepancyCents(input);

  const totalSalesCents = assertCents(netSalesCents + ivaCents + iepsCents, "totalSalesCents");
  const totalCollectedCents = assertCents(
    cashCollectedCents + cardBankCollectedCents,
    "totalCollectedCents"
  );
  const expectedCollectedCents = assertCents(totalSalesCents + tipsCents, "expectedCollected");

  if (totalCollectedCents !== expectedCollectedCents) {
    throw new AccountingError(
      `La liquidación (${totalCollectedCents}¢) no coincide con ventas + propinas (${expectedCollectedCents}¢)`
    );
  }

  const entries: JournalEntry[] = [];

  if (totalSalesCents > 0) {
    const salesLines: JournalLine[] = [
      makeJournalLine(
        SAT_ACCOUNTS.POS_RECEIVABLE.code,
        SAT_ACCOUNTS.POS_RECEIVABLE.name,
        totalSalesCents,
        0,
        `Ventas POS turno ${ref}`,
        ref
      ),
    ];
    if (netSalesCents > 0) {
      salesLines.push(
        makeJournalLine(
          SAT_ACCOUNTS.SALES_GENERAL.code,
          SAT_ACCOUNTS.SALES_GENERAL.name,
          0,
          netSalesCents,
          `Ingresos netos POS turno ${ref}`,
          ref
        )
      );
    }
    if (ivaCents > 0) {
      salesLines.push(
        makeJournalLine(
          SAT_ACCOUNTS.IVA_COLLECTED.code,
          SAT_ACCOUNTS.IVA_COLLECTED.name,
          0,
          ivaCents,
          `IVA trasladado cobrado turno ${ref}`,
          ref
        )
      );
    }
    if (iepsCents > 0) {
      salesLines.push(
        makeJournalLine(
          SAT_ACCOUNTS.IEPS_COLLECTED.code,
          SAT_ACCOUNTS.IEPS_COLLECTED.name,
          0,
          iepsCents,
          `IEPS trasladado cobrado turno ${ref}`,
          ref
        )
      );
    }
    entries.push(
      buildVerifiedEntry("POS_SALES", ref, `Póliza de ventas POS turno ${ref}`, salesLines)
    );
  }

  if (totalCollectedCents > 0) {
    const settlementLines: JournalLine[] = [];
    if (cashCollectedCents > 0) {
      settlementLines.push(
        makeJournalLine(
          SAT_ACCOUNTS.CASH_DRAWER.code,
          SAT_ACCOUNTS.CASH_DRAWER.name,
          cashCollectedCents,
          0,
          `Cobro en efectivo turno ${ref}`,
          ref
        )
      );
    }
    if (cardBankCollectedCents > 0) {
      settlementLines.push(
        makeJournalLine(
          SAT_ACCOUNTS.BANK_NATIONAL.code,
          SAT_ACCOUNTS.BANK_NATIONAL.name,
          cardBankCollectedCents,
          0,
          `Cobro con tarjeta/banco turno ${ref}`,
          ref
        )
      );
    }
    if (totalSalesCents > 0) {
      settlementLines.push(
        makeJournalLine(
          SAT_ACCOUNTS.POS_RECEIVABLE.code,
          SAT_ACCOUNTS.POS_RECEIVABLE.name,
          0,
          totalSalesCents,
          `Liquidación de clientes POS turno ${ref}`,
          ref
        )
      );
    }
    if (tipsCents > 0) {
      settlementLines.push(
        makeJournalLine(
          input.tipsAccountCode?.trim() || SAT_ACCOUNTS.SALARIES_AND_TIPS_PAYABLE.code,
          SAT_ACCOUNTS.SALARIES_AND_TIPS_PAYABLE.name,
          0,
          tipsCents,
          `Propinas por pagar turno ${ref}`,
          ref
        )
      );
    }
    entries.push(
      buildVerifiedEntry(
        "POS_SETTLEMENT",
        ref,
        `Póliza de cobro/liquidación POS turno ${ref}`,
        settlementLines
      )
    );
  }

  if (cashDiscrepancyCents < 0) {
    const shortageCents = Math.abs(cashDiscrepancyCents);
    entries.push(
      buildVerifiedEntry("POS_CASH_DISCREPANCY", ref, `Faltante en arqueo de caja turno ${ref}`, [
        makeJournalLine(
          SAT_ACCOUNTS.CASH_SHORTAGE.code,
          SAT_ACCOUNTS.CASH_SHORTAGE.name,
          shortageCents,
          0,
          `Faltante de caja turno ${ref}`,
          ref
        ),
        makeJournalLine(
          SAT_ACCOUNTS.CASH_DRAWER.code,
          SAT_ACCOUNTS.CASH_DRAWER.name,
          0,
          shortageCents,
          `Ajuste por faltante de caja turno ${ref}`,
          ref
        ),
      ])
    );
  } else if (cashDiscrepancyCents > 0) {
    entries.push(
      buildVerifiedEntry("POS_CASH_DISCREPANCY", ref, `Sobrante en arqueo de caja turno ${ref}`, [
        makeJournalLine(
          SAT_ACCOUNTS.CASH_DRAWER.code,
          SAT_ACCOUNTS.CASH_DRAWER.name,
          cashDiscrepancyCents,
          0,
          `Ajuste por sobrante de caja turno ${ref}`,
          ref
        ),
        makeJournalLine(
          SAT_ACCOUNTS.OTHER_INCOME_CASH_OVERAGE.code,
          SAT_ACCOUNTS.OTHER_INCOME_CASH_OVERAGE.name,
          0,
          cashDiscrepancyCents,
          `Sobrante de caja turno ${ref}`,
          ref
        ),
      ])
    );
  }

  return {
    shiftId,
    entries,
    lines: entries.flatMap((entry) => entry.lines),
    summary: {
      totalSalesCents,
      netSalesCents,
      ivaCents,
      iepsCents,
      cashCollectedCents,
      cardBankCollectedCents,
      tipsCents,
      cashDiscrepancyCents,
    },
  };
}
