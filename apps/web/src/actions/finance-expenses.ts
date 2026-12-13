"use server";

import {
  AccountMoveState,
  AccountMoveType,
  ExpenseClaimState,
  ExpensePaidBy,
  createId,
  withTenantTransaction,
} from "@dolphin/db";
import {
  AccountingError,
  SAT_ACCOUNTS,
  applyBasisPoints,
  buildExpenseEntry,
  getZonedDateRange,
  type ExpensePaymentSource,
} from "@dolphin/domain";
import type {
  AccountMoveDto,
  ExpenseClaimDto,
} from "@/components/finance/types";
import { requireTenantContext } from "@/lib/session";
import {
  recordExpenseSchema,
  type RecordExpenseInput,
} from "@/schemas/finance";
import {
  allocateJournalMoveNumber,
  canManageFinanceContext,
  ensureSatAccountingReady,
  revalidateFinancePaths,
  serializeAccountMove,
  serializeExpenseClaim,
  writeFinanceAuditLog,
  type FinanceActionResult,
} from "./finance-shared";

const PAID_BY_TO_DOMAIN_SOURCE: Record<ExpensePaidBy, ExpensePaymentSource> = {
  COMPANY_CASH_DRAWER: "CASH_DRAWER",
  COMPANY_BANK: "BANK",
  EMPLOYEE_REIMBURSE: "EMPLOYEE_REIMBURSEMENT",
};

export async function recordExpenseAction(
  rawInput: RecordExpenseInput,
): Promise<FinanceActionResult<{ expense: ExpenseClaimDto; move: AccountMoveDto }>> {
  const parsed = recordExpenseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del gasto",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return {
      ok: false,
      error: "No cuentas con permiso para registrar gastos",
    };
  }

  const data = parsed.data;
  const isDeductible = data.categoryAccountCode !== "601.83.01";
  const ivaCents =
    isDeductible && data.includeIva16
      ? applyBasisPoints(data.subtotalCents, 1600)
      : 0;
  const totalCents = data.subtotalCents + ivaCents;

  try {
    const created = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      if (data.employeeId) {
        const emp = await tx.employee.findFirst({
          where: { id: data.employeeId, isActive: true },
          select: { id: true },
        });
        if (!emp) {
          return {
            ok: false as const,
            error: "Empleado seleccionado no encontrado",
          };
        }
      }

      const { accountByCode, journalByCode } = await ensureSatAccountingReady(
        tx,
        ctx.organization.id,
      );
      const compJournal = journalByCode.get("COMP");
      if (!compJournal) throw new Error("Diario COMP no disponible");

      const moveNumber = await allocateJournalMoveNumber(tx, compJournal.id);
      const domainAccountCode =
        data.categoryAccountCode === "115.02.01"
          ? SAT_ACCOUNTS.COST_OF_SALES.code
          : data.categoryAccountCode;

      const journalEntry = buildExpenseEntry({
        reference: moveNumber,
        description: data.description,
        subtotalCents: data.subtotalCents,
        ivaCents,
        isDeductible,
        expenseAccountCode: domainAccountCode,
        paymentSource: PAID_BY_TO_DOMAIN_SOURCE[data.paidBy],
      });

      const expenseRange = getZonedDateRange(
        data.expenseDate,
        ctx.location.timezone,
      );
      const expenseDateUtc = new Date(
        Math.floor((expenseRange.start.getTime() + expenseRange.end.getTime()) / 2),
      );

      const move = await tx.accountMove.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          journalId: compJournal.id,
          moveNumber,
          ref: data.cfdiUuid ?? moveNumber,
          moveType: AccountMoveType.EXPENSE_REPORT,
          state: AccountMoveState.POSTED,
          date: expenseDateUtc,
          amountUntaxedCents: data.subtotalCents,
          amountTaxCents: ivaCents,
          amountTotalCents: totalCents,
          notes: data.description,
          postedAt: new Date(),
          postedByUserId: ctx.actorUserId,
          lines: {
            create: journalEntry.lines.map((line) => {
              const targetCode =
                data.categoryAccountCode === "115.02.01" &&
                line.accountCode === SAT_ACCOUNTS.COST_OF_SALES.code
                  ? "115.02.01"
                  : line.accountCode;
              const accountId = accountByCode.get(targetCode);
              if (!accountId) {
                throw new Error(`Cuenta SAT faltante: ${targetCode}`);
              }
              return {
                id: createId(),
                organizationId: ctx.organization.id,
                locationId: ctx.location.id,
                accountId,
                label: line.description ?? data.description,
                debitCents: line.debitCents,
                creditCents: line.creditCents,
                balanceCents: line.debitCents - line.creditCents,
              };
            }),
          },
        },
        include: {
          journal: { select: { code: true, name: true, type: true } },
          lines: {
            include: { account: { select: { code: true, name: true } } },
            orderBy: [{ debitCents: "desc" }, { id: "asc" }],
          },
        },
      });

      const expense = await tx.expenseClaim.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          employeeId:
            data.paidBy === ExpensePaidBy.EMPLOYEE_REIMBURSE
              ? data.employeeId
              : null,
          categoryAccountCode: data.categoryAccountCode,
          supplierName: data.supplierName,
          supplierRfc: data.supplierRfc,
          description: data.description,
          expenseDate: expenseDateUtc,
          amountUntaxedCents: data.subtotalCents,
          taxCents: ivaCents,
          amountTotalCents: totalCents,
          paidBy: data.paidBy,
          hasCfdi: Boolean(data.cfdiUuid),
          cfdiUuid: data.cfdiUuid,
          state: ExpenseClaimState.POSTED,
          moveId: move.id,
          createdByUserId: ctx.actorUserId,
        },
        include: {
          employee: { select: { fullName: true } },
          move: { select: { moveNumber: true } },
        },
      });

      await writeFinanceAuditLog(tx, ctx, {
        action: "finance.expense_recorded",
        entityType: "ExpenseClaim",
        entityId: expense.id,
        metadata: {
          moveNumber: move.moveNumber,
          categoryAccountCode: data.categoryAccountCode,
          amountTotalCents: totalCents,
          paidBy: data.paidBy,
        },
      });

      return {
        ok: true as const,
        expense: serializeExpenseClaim(expense),
        move: serializeAccountMove(move),
      };
    });

    if (!created.ok) {
      return { ok: false, error: created.error };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      data: { expense: created.expense, move: created.move },
    };
  } catch (err) {
    if (err instanceof AccountingError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "No pudimos registrar el gasto ni su póliza SAT" };
  }
}
