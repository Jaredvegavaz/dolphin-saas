import { Cents, assertCents, assertNonNegativeCents } from "../money/index";
import {
  AccountingError,
  JournalEntry,
  JournalLine,
  SAT_ACCOUNTS,
  buildVerifiedEntry,
  makeJournalLine,
} from "./sat-accounts";

export type ExpensePaymentSource = "CASH_DRAWER" | "BANK" | "EMPLOYEE_REIMBURSEMENT";

export interface ExpenseEntryInput {
  reference: string;
  description: string;
  subtotalCents: Cents;
  ivaCents?: Cents;
  isDeductible: boolean;
  expenseAccountCode?: string;
  paymentSource: ExpensePaymentSource;
}

const EXPENSE_PAYMENT_ACCOUNTS: Readonly<
  Record<ExpensePaymentSource, { code: string; name: string }>
> = {
  CASH_DRAWER: { code: SAT_ACCOUNTS.CASH_DRAWER.code, name: SAT_ACCOUNTS.CASH_DRAWER.name },
  BANK: { code: SAT_ACCOUNTS.BANK_NATIONAL.code, name: SAT_ACCOUNTS.BANK_NATIONAL.name },
  EMPLOYEE_REIMBURSEMENT: {
    code: SAT_ACCOUNTS.EMPLOYEE_REIMBURSEMENT.code,
    name: SAT_ACCOUNTS.EMPLOYEE_REIMBURSEMENT.name,
  },
};

/**
 * Builds a balanced SAT Mexico expense journal entry:
 * - Deductible: 601.xx (subtotal) + 119.01.01 (IVA) -> 101.01.01 / 102.01.01 / 201.01.02
 * - Non-deductible: 601.83.01 (total gross, no creditable IVA) -> 101.01.01 / 102.01.01 / 201.01.02
 */
export function buildExpenseEntry(input: ExpenseEntryInput): JournalEntry {
  const reference = input.reference.trim();
  const description = input.description.trim();
  if (!reference || !description) {
    throw new AccountingError("reference y description del gasto son obligatorios");
  }

  const subtotalCents = assertNonNegativeCents(input.subtotalCents, "subtotalCents");
  const ivaCents = assertNonNegativeCents(input.ivaCents ?? 0, "ivaCents");
  const totalCents = assertCents(subtotalCents + ivaCents, "totalCents");

  if (totalCents <= 0) {
    throw new AccountingError("El monto total del gasto debe ser mayor a cero");
  }

  const creditTarget = EXPENSE_PAYMENT_ACCOUNTS[input.paymentSource];
  const lines: JournalLine[] = [];

  if (input.isDeductible) {
    const accountCode = input.expenseAccountCode?.trim() || SAT_ACCOUNTS.OTHER_OVERHEADS.code;
    if (!/^(501|505|601|602)\./.test(accountCode)) {
      throw new AccountingError(
        `Cuenta de gasto deducible inválida (${accountCode}); se esperaba serie 501/505/601/602`
      );
    }
    if (accountCode === SAT_ACCOUNTS.NON_DEDUCTIBLE_EXPENSE.code) {
      throw new AccountingError(
        "Un gasto deducible no puede registrarse en la cuenta 601.83.01 (no deducibles)"
      );
    }
    if (subtotalCents > 0) {
      lines.push(makeJournalLine(accountCode, undefined, subtotalCents, 0, description, reference));
    }
    if (ivaCents > 0) {
      lines.push(
        makeJournalLine(
          SAT_ACCOUNTS.IVA_PENDING_PAYMENT.code,
          SAT_ACCOUNTS.IVA_PENDING_PAYMENT.name,
          ivaCents,
          0,
          `IVA acreditable - ${description}`,
          reference
        )
      );
    }
  } else {
    lines.push(
      makeJournalLine(
        SAT_ACCOUNTS.NON_DEDUCTIBLE_EXPENSE.code,
        SAT_ACCOUNTS.NON_DEDUCTIBLE_EXPENSE.name,
        totalCents,
        0,
        description,
        reference
      )
    );
  }

  lines.push(
    makeJournalLine(creditTarget.code, creditTarget.name, 0, totalCents, description, reference)
  );

  return buildVerifiedEntry("EXPENSE", reference, description, lines);
}
