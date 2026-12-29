import {
  CashMovementType,
  createId,
  PosOrderState,
  PosSessionState,
  PrinterPaperSize,
  PrinterUseType,
  PrintJobStatus,
  PrintJobType,
  Prisma,
  withTenantTransaction,
} from "@dolphin/db";
import {
  calculateShiftDiscrepancy,
  formatCentsToMxn,
  getDailyOrderNumberDateRange,
  validateCloseShift,
} from "@dolphin/domain";
import {
  bufferToBase64,
  buildCashShiftTicket,
  generateEscPosBuffer,
} from "@dolphin/printing";
import { PIN_LIMIT, takeAttempt } from "@/lib/attempt-limit";
import { lockOpenShifts } from "@/lib/order-locks";
import type { TenantSessionContext } from "@/lib/session";
import type { CloseCashSessionInput } from "@/schemas/cash";
import {
  buildClosingSummaryJson,
  buildShiftTicketData,
  computeSessionSummaryFromTx,
  resolveCashAuthority,
  verifyManagerPinOverride,
} from "./cash-server-helpers";
import type { CashActionResult, ClosedSessionReportPayload } from "./types";

export async function executeCloseCashSession(
  ctx: TenantSessionContext,
  input: CloseCashSessionInput,
): Promise<CashActionResult<ClosedSessionReportPayload>> {
  const authority = resolveCashAuthority(ctx);
  if (!authority.canOperateCash) {
    return {
      ok: false,
      code: "FORBIDDEN",
      statusCode: 403,
      error: "Tu puesto no tiene permisos para realizar el corte de caja",
    };
  }

  const { sessionId, closingCashCents, closingNotes, denominationCounts, managerPin } = input;
  const terminalReportCents = input.terminalReportCents ?? null;

  try {
    const closedResult = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOpenShifts(tx, ctx.location.id);
      const session = await tx.posSession.findFirst({
        where: { id: sessionId, locationId: ctx.location.id },
        include: {
          terminalConfig: { select: { id: true, name: true, maxClosingDiffCents: true } },
          openedByUser: { select: { id: true, name: true } },
        },
      });
      if (!session) throw new Error("NOT_FOUND:Turno de caja no encontrado");

      const dayRange = getDailyOrderNumberDateRange(ctx.location.timezone, session.openedAt);
      const openDraftOrders = await tx.posOrder.findMany({
        where: {
          locationId: ctx.location.id,
          state: PosOrderState.DRAFT,
          OR: [
            { sessionId: session.id },
            { createdAt: { gte: dayRange.start, lte: dayRange.end } },
          ],
        },
        select: {
          id: true,
          orderNumber: true,
          dailyFolio: true,
          serviceType: true,
          customerName: true,
          ticketCode: true,
          totalCents: true,
          table: { select: { name: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 10,
      });

      const shiftStatus =
        session.state === PosSessionState.OPENED
          ? "OPEN"
          : session.state === PosSessionState.CLOSING_CONTROL
            ? "CLOSING_CONTROL"
            : session.state === PosSessionState.OPENING_CONTROL
              ? "OPENING_CONTROL"
              : "CLOSED";

      const closeCheck = validateCloseShift({
        shiftStatus,
        actualCashCents: closingCashCents,
        draftOrdersCount: openDraftOrders.length,
      });

      if (!closeCheck.isValid) {
        if (openDraftOrders.length > 0) {
          return {
            blockedByDrafts: openDraftOrders.map((o) => ({
              id: o.id,
              orderNumber: o.orderNumber,
              dailyFolio: o.dailyFolio,
              serviceType: o.serviceType,
              customerName: o.customerName,
              ticketCode: o.ticketCode,
              tableName: o.table?.name ?? null,
              totalCents: o.totalCents,
            })),
          };
        }
        throw new Error(`VALIDATION:${closeCheck.error ?? "No se puede cerrar el turno"}`);
      }

      const summary = await computeSessionSummaryFromTx(tx, session.id, session.openingCashCents);
      const discrepancy = calculateShiftDiscrepancy(
        summary.expectedCashCents,
        closingCashCents,
        session.terminalConfig.maxClosingDiffCents,
      );

      let overridingManager: { id: string; fullName: string } | null = null;
      if (discrepancy.requiresManagerOverride && !authority.isManager) {
        if (!managerPin || managerPin.trim().length === 0) {
          return { needsManagerPin: true as const, maxDiffCents: session.terminalConfig.maxClosingDiffCents };
        }
        const attempt = takeAttempt(PIN_LIMIT, `manager:${ctx.organization.id}:${ctx.user.id}`);
        if (!attempt.ok) {
          return {
            needsManagerPin: true as const,
            pinError: attempt.error,
            maxDiffCents: session.terminalConfig.maxClosingDiffCents,
          };
        }
        overridingManager = await verifyManagerPinOverride(tx, managerPin.trim(), ctx.location.id);
        if (!overridingManager) {
          return {
            needsManagerPin: true as const,
            pinError: "PIN de gerente incorrecto o sin autorización.",
            maxDiffCents: session.terminalConfig.maxClosingDiffCents,
          };
        }
        attempt.refund();
      }

      const closedAt = new Date();
      const closedByName = overridingManager?.fullName ?? ctx.operator?.fullName ?? ctx.user.name;
      const [receiptPrinter, ordersCount] = await Promise.all([
        tx.kitchenPrinter.findFirst({
          where: { locationId: ctx.location.id, useType: PrinterUseType.RECEIPT, isActive: true },
          orderBy: { createdAt: "asc" },
        }),
        tx.posOrder.count({
          where: { sessionId: session.id, state: { in: [PosOrderState.PAID, PosOrderState.POSTED] } },
        }),
      ]);

      const paper = receiptPrinter?.paperSize === PrinterPaperSize.MM_58 ? "58mm" : "80mm";
      const ticket = buildCashShiftTicket(
        buildShiftTicketData({
          businessName: ctx.organization.name,
          branchName: ctx.location.name,
          terminalName: session.terminalConfig.name,
          shiftId: session.id,
          shiftCode: session.code,
          openedBy: session.openedByUser.name,
          closedBy: closedByName,
          openedAt: session.openedAt,
          closedAt,
          timeZone: ctx.location.timezone,
          summary,
          expectedCashCents: summary.expectedCashCents,
          actualCashCents: closingCashCents,
          differenceCents: discrepancy.differenceCents,
          discrepancyStatus: discrepancy.status,
          notes: closingNotes && closingNotes.length > 0 ? closingNotes : null,
        }),
        paper,
      );

      await tx.posSession.update({
        where: { id: session.id },
        data: {
          state: PosSessionState.CLOSED,
          closedByUserId: ctx.actorUserId,
          closedAt,
          expectedCashCents: summary.expectedCashCents,
          closingCashCents,
          closingDiffCents: discrepancy.differenceCents,
          closingNotes: closingNotes && closingNotes.length > 0 ? closingNotes : null,
          closingSummaryJson: buildClosingSummaryJson({
            summary,
            closingCashCents,
            discrepancy,
            ordersCount,
            denominationCounts,
            authorizedByEmployeeId: overridingManager?.id ?? null,
            ticketText: ticket.text,
            terminalReportCents,
          }),
        },
      });

      const postedUpdate = await tx.posOrder.updateMany({
        where: { sessionId: session.id, state: PosOrderState.PAID },
        data: { state: PosOrderState.POSTED },
      });

      if (discrepancy.differenceCents !== 0) {
        await tx.cashMovement.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            sessionId: session.id,
            employeeId: overridingManager?.id ?? ctx.operator?.employeeId ?? null,
            createdByUserId: ctx.actorUserId,
            type: CashMovementType.CLOSING_DIFF,
            amountCents: discrepancy.differenceCents,
            reason: `${discrepancy.label} en corte de caja (${session.code})`,
          },
        });
      }

      const printJob = await tx.printJob.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          printerId: receiptPrinter?.id ?? null,
          jobType: PrintJobType.SHIFT_CLOSE,
          status: PrintJobStatus.PENDING,
          payloadText: ticket.text,
          escposBase64: bufferToBase64(
            generateEscPosBuffer({
              text: ticket.text,
              cut: true,
              openCashDrawer: receiptPrinter?.openCashDrawer ?? false,
            }),
          ),
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: overridingManager?.id ?? ctx.operator?.employeeId ?? null,
          action: "pos_session.closed",
          entityType: "PosSession",
          entityId: session.id,
          metadata: {
            code: session.code,
            expectedCashCents: summary.expectedCashCents,
            closingCashCents,
            closingDiffCents: discrepancy.differenceCents,
            discrepancyStatus: discrepancy.status,
            postedOrdersCount: postedUpdate.count,
            printJobId: printJob.id,
          } satisfies Prisma.InputJsonValue,
        },
      });

      return {
        report: {
          sessionId: session.id,
          code: session.code,
          terminalName: session.terminalConfig.name,
          openedAt: session.openedAt.toISOString(),
          closedAt: closedAt.toISOString(),
          openedByName: session.openedByUser.name,
          closedByName,
          summary,
          closingCashCents,
          differenceCents: discrepancy.differenceCents,
          discrepancyStatus: discrepancy.status,
          discrepancyLabel: discrepancy.label,
          ordersCount,
          terminalReportCents,
          ticketText: ticket.text,
          printJobId: printJob.id,
        } satisfies ClosedSessionReportPayload,
      };
    });

    if ("blockedByDrafts" in closedResult && closedResult.blockedByDrafts) {
      return {
        ok: false,
        code: "DRAFT_ORDERS_OPEN",
        statusCode: 409,
        draftOrders: closedResult.blockedByDrafts,
        error: `No puedes cerrar la caja todavía. Cuentas sin cobrar: ${closedResult.blockedByDrafts.length}.`,
      };
    }

    if ("needsManagerPin" in closedResult && closedResult.needsManagerPin) {
      return {
        ok: false,
        code: "MANAGER_PIN_REQUIRED",
        statusCode: 403,
        error: closedResult.pinError ?? `La diferencia supera el límite permitido (${formatCentsToMxn(closedResult.maxDiffCents)}). Ingresa el PIN de un gerente para autorizar el corte.`,
      };
    }

    return { ok: true, data: closedResult.report };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.startsWith("NOT_FOUND:")) {
        return { ok: false, code: "NOT_FOUND", statusCode: 404, error: error.message.slice(10) };
      }
      if (error.message.startsWith("VALIDATION:")) {
        return { ok: false, code: "VALIDATION", statusCode: 409, error: error.message.slice(11) };
      }
    }
    return { ok: false, error: "No pudimos completar el corte de caja. Intenta de nuevo." };
  }
}
