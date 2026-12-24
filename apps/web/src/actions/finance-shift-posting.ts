"use server";

import {
  AccountMoveState,
  AccountMoveType,
  OrderPaymentStatus,
  PosOrderState,
  PosSessionState,
  createId,
  withTenantTransaction,
} from "@dolphin/db";
import {
  AccountingError,
  SAT_ACCOUNTS,
  buildPosShiftCloseEntries,
} from "@dolphin/domain";
import type { AccountMoveDto } from "@/components/finance/types";
import { requireTenantContext } from "@/lib/session";
import type { RawOrderPaymentForShift } from "@/schemas/cash";
import {
  postShiftToLedgerSchema,
  type PostShiftToLedgerInput,
} from "@/schemas/finance";
import {
  allocateJournalMoveNumber,
  buildShiftAccountingInputFromDb,
  canManageFinanceContext,
  ensureSatAccountingReady,
  revalidateFinancePaths,
  serializeAccountMove,
  writeFinanceAuditLog,
  type FinanceActionResult,
} from "./finance-shared";

function resolveShiftJournalCode(
  entryType: "POS_SALES" | "POS_SETTLEMENT" | "POS_CASH_DISCREPANCY" | "EXPENSE",
  hasCashLines: boolean,
): "VENT" | "CAJA" | "BANC" {
  if (entryType === "POS_SALES") return "VENT";
  if (entryType === "POS_CASH_DISCREPANCY") return "CAJA";
  return hasCashLines ? "CAJA" : "BANC";
}

export async function postShiftToLedgerAction(
  rawInput: PostShiftToLedgerInput = {},
): Promise<
  FinanceActionResult<{
    postedSessionIds: string[];
    createdMoves: AccountMoveDto[];
  }>
> {
  const parsed = postShiftToLedgerSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Turno de caja inválido",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return {
      ok: false,
      error: "No cuentas con permiso para contabilizar pólizas",
    };
  }

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const targetSessions = await tx.posSession.findMany({
        where: {
          locationId: ctx.location.id,
          state: PosSessionState.CLOSED,
          accountMoves: { none: {} },
          ...(parsed.data.sessionId ? { id: parsed.data.sessionId } : {}),
        },
        orderBy: { closedAt: "asc" },
      });

      if (targetSessions.length === 0) {
        return {
          ok: false as const,
          error: parsed.data.sessionId
            ? "El turno seleccionado no está cerrado o ya fue contabilizado"
            : "No hay cortes de caja cerrados pendientes por contabilizar",
        };
      }

      const { accountByCode, journalByCode } = await ensureSatAccountingReady(
        tx,
        ctx.organization.id,
      );

      const postedSessionIds: string[] = [];
      const createdMoves: AccountMoveDto[] = [];

      for (const session of targetSessions) {
        const [payments, orders] = await Promise.all([
          tx.orderPayment.findMany({
            where: {
              sessionId: session.id,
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
          tx.posOrder.findMany({
            where: {
              sessionId: session.id,
              state: { in: [PosOrderState.PAID, PosOrderState.POSTED] },
            },
            select: { taxCents: true },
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

        const built = buildPosShiftCloseEntries(
          buildShiftAccountingInputFromDb({
            sessionId: session.id,
            sessionCode: session.code,
            expectedCashCents: session.expectedCashCents,
            closingCashCents: session.closingCashCents,
            closingDiffCents: session.closingDiffCents,
            payments: rawPayments,
            ordersTaxCents: orders.reduce((sum, o) => sum + o.taxCents, 0),
          }),
        );

        if (built.entries.length === 0) continue;

        const entryDate = session.closedAt ?? new Date();
        for (const entry of built.entries) {
          const hasCashLines = entry.lines.some(
            (l) => l.accountCode === SAT_ACCOUNTS.CASH_DRAWER.code,
          );
          const jCode = resolveShiftJournalCode(entry.entryType, hasCashLines);
          const journalMeta = journalByCode.get(jCode);
          if (!journalMeta) throw new Error(`Diario ${jCode} no encontrado`);

          const moveNumber = await allocateJournalMoveNumber(tx, journalMeta.id);
          const moveType =
            entry.entryType === "POS_SALES"
              ? AccountMoveType.OUT_INVOICE
              : AccountMoveType.ENTRY;

          const move = await tx.accountMove.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: ctx.location.id,
              journalId: journalMeta.id,
              moveNumber,
              ref: session.code,
              moveType,
              state: AccountMoveState.POSTED,
              date: entryDate,
              amountUntaxedCents:
                entry.entryType === "POS_SALES"
                  ? built.summary.netSalesCents
                  : entry.totalDebitCents,
              amountTaxCents:
                entry.entryType === "POS_SALES"
                  ? built.summary.ivaCents + built.summary.iepsCents
                  : 0,
              amountTotalCents: entry.totalDebitCents,
              posSessionId: session.id,
              notes: entry.description,
              postedAt: new Date(),
              postedByUserId: ctx.actorUserId,
              lines: {
                create: entry.lines.map((line) => {
                  const accountId = accountByCode.get(line.accountCode);
                  if (!accountId) {
                    throw new Error(`Cuenta SAT faltante: ${line.accountCode}`);
                  }
                  return {
                    id: createId(),
                    organizationId: ctx.organization.id,
                    locationId: ctx.location.id,
                    accountId,
                    label: line.description ?? entry.description,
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

          createdMoves.push(serializeAccountMove(move));
        }

        postedSessionIds.push(session.id);
        await writeFinanceAuditLog(tx, ctx, {
          action: "finance.pos_shift_posted",
          entityType: "PosSession",
          entityId: session.id,
          metadata: {
            code: session.code,
            totalSalesCents: built.summary.totalSalesCents,
            tipsCents: built.summary.tipsCents,
            discrepancyCents: built.summary.cashDiscrepancyCents,
          },
        });
      }

      if (createdMoves.length === 0) {
        return {
          ok: false as const,
          error:
            "Los cortes pendientes no tienen ventas ni diferencias de efectivo para contabilizar",
        };
      }

      return { ok: true as const, postedSessionIds, createdMoves };
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      data: {
        postedSessionIds: result.postedSessionIds,
        createdMoves: result.createdMoves,
      },
    };
  } catch (err) {
    if (err instanceof AccountingError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "No pudimos contabilizar el corte de caja" };
  }
}
