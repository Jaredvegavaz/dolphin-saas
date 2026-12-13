import { z } from "zod";
import {
  Cents,
  NonNegativeCentsSchema,
  assertCents,
  assertNonNegativeCents,
  normalizeZero,
} from "../money/index";

export class AccountingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountingError";
    Object.setPrototypeOf(this, AccountingError.prototype);
  }
}

export const SatAccountCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{3}\.\d{2}(?:\.\d{2})?$/, "Código de cuenta SAT inválido (ej. 101.01.01)");

export const SAT_ACCOUNTS = {
  CASH_DRAWER: { code: "101.01.01", name: "Caja y efectivo", category: "ASSET" },
  BANK_NATIONAL: { code: "102.01.01", name: "Bancos nacionales", category: "ASSET" },
  POS_RECEIVABLE: { code: "105.01.02", name: "Clientes nacionales (PoS)", category: "ASSET" },
  IVA_PENDING_PAYMENT: { code: "119.01.01", name: "IVA pendiente de pago", category: "ASSET" },
  SUPPLIERS_NATIONAL: { code: "201.01.01", name: "Proveedores nacionales", category: "LIABILITY" },
  EMPLOYEE_REIMBURSEMENT: {
    code: "201.01.02",
    name: "Reembolso empleados",
    category: "LIABILITY",
  },
  IVA_COLLECTED: { code: "208.01.01", name: "IVA trasladado cobrado", category: "LIABILITY" },
  IEPS_COLLECTED: { code: "208.02.01", name: "IEPS trasladado cobrado", category: "LIABILITY" },
  SALARIES_AND_TIPS_PAYABLE: {
    code: "210.01.01",
    name: "Provisión de sueldos y salarios por pagar",
    category: "LIABILITY",
  },
  SALES_GENERAL: {
    code: "401.01.01",
    name: "Ventas y/o servicios gravados a la tasa general",
    category: "INCOME",
  },
  SALES_RETURNS_DISCOUNTS: {
    code: "402.01.01",
    name: "Devoluciones, descuentos o bonificaciones sobre ventas",
    category: "INCOME",
  },
  OTHER_INCOME_CASH_OVERAGE: {
    code: "403.01.01",
    name: "Otros ingresos (sobrante de caja)",
    category: "INCOME",
  },
  COST_OF_SALES: { code: "501.01.01", name: "Costo de venta", category: "COGS" },
  NON_DEDUCTIBLE_EXPENSE: {
    code: "601.83.01",
    name: "Gastos no deducibles (sin requisitos fiscales)",
    category: "OPEX",
  },
  OTHER_OVERHEADS: { code: "601.84.01", name: "Otros gastos generales", category: "OPEX" },
  CASH_SHORTAGE: {
    code: "601.84.02",
    name: "Diferencia en caja (faltante)",
    category: "OPEX",
  },
} as const;

export const JournalLineSchema = z.object({
  accountCode: z.string().trim().min(1, "accountCode es obligatorio"),
  accountName: z.string().trim().optional(),
  debitCents: NonNegativeCentsSchema,
  creditCents: NonNegativeCentsSchema,
  description: z.string().trim().optional(),
  reference: z.string().trim().optional(),
});

export type JournalLine = z.infer<typeof JournalLineSchema>;

export interface BalancedJournalResult {
  totalDebitCents: Cents;
  totalCreditCents: Cents;
  lineCount: number;
}

/**
 * Verifies double-entry integrity: at least one line, non-negative safe integers,
 * no single line with both debit > 0 and credit > 0, and sum(debit) === sum(credit).
 */
export function assertBalancedJournalLines(lines: readonly JournalLine[]): BalancedJournalResult {
  if (lines.length === 0) {
    throw new AccountingError("La póliza debe contener al menos una partida");
  }

  let totalDebitCents = 0;
  let totalCreditCents = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.accountCode || !line.accountCode.trim()) {
      throw new AccountingError(`Partida ${i + 1}: código de cuenta vacío`);
    }
    const debit = assertNonNegativeCents(line.debitCents, `lines[${i}].debitCents`);
    const credit = assertNonNegativeCents(line.creditCents, `lines[${i}].creditCents`);

    if (debit > 0 && credit > 0) {
      throw new AccountingError(
        `Partida ${i + 1} (${line.accountCode}): no puede tener cargo y abono simultáneos`
      );
    }

    totalDebitCents = assertCents(totalDebitCents + debit, "totalDebitCents");
    totalCreditCents = assertCents(totalCreditCents + credit, "totalCreditCents");
  }

  if (totalDebitCents !== totalCreditCents) {
    throw new AccountingError(
      `Póliza descuadrada: cargos (${totalDebitCents}¢) != abonos (${totalCreditCents}¢)`
    );
  }

  return {
    totalDebitCents: normalizeZero(totalDebitCents),
    totalCreditCents: normalizeZero(totalCreditCents),
    lineCount: lines.length,
  };
}

export type JournalEntryType = "POS_SALES" | "POS_SETTLEMENT" | "POS_CASH_DISCREPANCY" | "EXPENSE";

export interface JournalEntry {
  entryType: JournalEntryType;
  reference: string;
  description: string;
  lines: JournalLine[];
  totalDebitCents: Cents;
  totalCreditCents: Cents;
}

export function makeJournalLine(
  accountCode: string,
  accountName: string | undefined,
  debitCents: Cents,
  creditCents: Cents,
  description: string,
  reference: string
): JournalLine {
  return {
    accountCode,
    ...(accountName ? { accountName } : {}),
    debitCents,
    creditCents,
    description,
    reference,
  };
}

export function buildVerifiedEntry(
  entryType: JournalEntryType,
  reference: string,
  description: string,
  lines: JournalLine[]
): JournalEntry {
  const balance = assertBalancedJournalLines(lines);
  return {
    entryType,
    reference,
    description,
    lines,
    totalDebitCents: balance.totalDebitCents,
    totalCreditCents: balance.totalCreditCents,
  };
}

