import {
  CashMovementType,
  createId,
  PosSessionState,
  PrinterPaperSize,
  PrinterUseType,
  PrintJobStatus,
  PrintJobType,
  Prisma,
  withTenantTransaction,
} from "@dolphin/db";
import { formatCentsToMxn, validateCashMovement, validateOpenShift } from "@dolphin/domain";
import { bufferToBase64, buildCashShiftTicket, generateEscPosBuffer } from "@dolphin/printing";
import {
  resolveRequiredActorUserId,
  type TenantSessionContext,
} from "@/lib/session";
import { lockOpenShifts } from "@/lib/order-locks";
import type {
  CreateCashMovementInput,
  OpenCashSessionInput,
  ReprintShiftZInput,
} from "@/schemas/cash";
import {
  buildShiftTicketData,
  computeSessionSummaryFromTx,
  isUniqueConstraintError,
  resolveCashAuthority,
} from "./cash-server-helpers";
import type { CashActionResult } from "./types";

export async function executeOpenCashSession(
  ctx: TenantSessionContext,
  input: OpenCashSessionInput,
): Promise<CashActionResult<{ sessionId: string; code: string }>> {
  if (!resolveCashAuthority(ctx).canOperateCash) {
    return {
      ok: false,
      code: "FORBIDDEN",
      statusCode: 403,
      error: "Tu puesto no tiene permisos para abrir turnos de caja",
    };
  }

  const { terminalConfigId, openingCashCents, openingNotes, denominationCounts, differenceIsKnown } =
    input;

  try {
    const created = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const terminal = await tx.posTerminalConfig.findFirst({
        where: { id: terminalConfigId, locationId: ctx.location.id, isActive: true },
        select: { id: true, name: true },
      });
      if (!terminal) {
        throw new Error("NOT_FOUND:La terminal seleccionada no existe en esta sucursal");
      }

      const [existingOpen, priorClosed, orgSessionCount] = await Promise.all([
        tx.posSession.findFirst({
          where: { terminalConfigId: terminal.id, state: { not: PosSessionState.CLOSED } },
          select: { id: true },
        }),
        tx.posSession.findFirst({
          where: { terminalConfigId: terminal.id, state: PosSessionState.CLOSED },
          orderBy: { closedAt: "desc" },
          select: { closingCashCents: true },
        }),
        tx.posSession.count(),
      ]);

      const validation = validateOpenShift({
        initialCashCents: openingCashCents,
        hasExistingOpenShift: Boolean(existingOpen),
      });
      if (!validation.isValid) {
        throw new Error(`SESSION_EXISTS:${validation.error ?? "Turno ya abierto"}`);
      }

      const priorCloseCents = priorClosed?.closingCashCents ?? openingCashCents;
      const differenceCents = openingCashCents - priorCloseCents;
      if (differenceCents !== 0 && differenceIsKnown === undefined) {
        throw new Error(
          `NEEDS_ANSWER:El último cierre contó ${formatCentsToMxn(priorCloseCents)}. Di si la diferencia se retiró a propósito`,
        );
      }

      const baseCode = `POS/${new Date().getFullYear()}/${String(orgSessionCount + 1).padStart(3, "0")}`;
      const conflict = await tx.posSession.findFirst({ where: { code: baseCode }, select: { id: true } });
      const code = conflict ? `${baseCode}-${createId().slice(-4).toUpperCase()}` : baseCode;

      const openingControl = await tx.posSession.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          terminalConfigId: terminal.id,
          code,
          openedByUserId: await resolveRequiredActorUserId(tx, ctx),
          currentOperatorEmployeeId: ctx.operator?.employeeId ?? null,
          state: PosSessionState.OPENING_CONTROL,
          openingCashCents,
          expectedCashCents: openingCashCents,
          openingNotes: openingNotes && openingNotes.length > 0 ? openingNotes : null,
        },
        select: { id: true },
      });

      const opened = await tx.posSession.update({
        where: { id: openingControl.id },
        data: { state: PosSessionState.OPENED },
        select: { id: true, code: true },
      });

      if (differenceCents !== 0) {
        await tx.cashMovement.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            sessionId: opened.id,
            employeeId: ctx.operator?.employeeId ?? null,
            createdByUserId: ctx.actorUserId,
            type: differenceIsKnown
              ? CashMovementType.BETWEEN_SHIFTS
              : CashMovementType.OPENING_DIFF,
            amountCents: differenceCents,
            reason: `El último cierre contó ${formatCentsToMxn(priorCloseCents)}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "pos_session.opened",
          entityType: "PosSession",
          entityId: opened.id,
          metadata: {
            terminalConfigId: terminal.id,
            terminalName: terminal.name,
            code: opened.code,
            openingCashCents,
            denominationCounts: denominationCounts ?? null,
          } satisfies Prisma.InputJsonValue,
        },
      });

      return opened;
    });

    return { ok: true, data: { sessionId: created.id, code: created.code } };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        code: "SESSION_EXISTS",
        statusCode: 409,
        error: "Ya existe un turno abierto para esta terminal. Recarga la vista.",
      };
    }
    if (error instanceof Error) {
      if (error.message.startsWith("SESSION_EXISTS:")) {
        return { ok: false, code: "SESSION_EXISTS", statusCode: 409, error: error.message.slice(15) };
      }
      if (error.message.startsWith("NEEDS_ANSWER:")) {
        return { ok: false, code: "VALIDATION", error: error.message.slice(13) };
      }
      if (error.message.startsWith("NOT_FOUND:")) {
        return { ok: false, code: "NOT_FOUND", statusCode: 404, error: error.message.slice(10) };
      }
    }
    return { ok: false, error: "No pudimos abrir el turno de caja. Intenta de nuevo." };
  }
}

export async function executeRegisterCashMovement(
  ctx: TenantSessionContext,
  input: CreateCashMovementInput,
): Promise<CashActionResult<{ movementId: string; expectedCashCents: number }>> {
  if (!resolveCashAuthority(ctx).canOperateCash) {
    return {
      ok: false,
      code: "FORBIDDEN",
      statusCode: 403,
      error: "Tu puesto no tiene permisos para registrar movimientos de caja",
    };
  }

  const { sessionId, type, amountCents, reason } = input;
  const domainCheck = validateCashMovement({ type, amountCents, reason });
  if (!domainCheck.isValid) {
    return { ok: false, code: "VALIDATION", error: domainCheck.error ?? "Movimiento inválido" };
  }

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOpenShifts(tx, ctx.location.id);
      const session = await tx.posSession.findFirst({
        where: { id: sessionId, locationId: ctx.location.id, state: PosSessionState.OPENED },
        select: { id: true, openingCashCents: true },
      });
      if (!session) throw new Error("NOT_FOUND:No encontramos un turno abierto en esta sucursal");

      const movement = await tx.cashMovement.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          sessionId: session.id,
          employeeId: ctx.operator?.employeeId ?? null,
          createdByUserId: ctx.actorUserId,
          type: type === "CASH_IN" ? CashMovementType.CASH_IN : CashMovementType.CASH_OUT,
          amountCents,
          reason,
        },
        select: { id: true },
      });

      const summary = await computeSessionSummaryFromTx(tx, session.id, session.openingCashCents);
      await tx.posSession.update({
        where: { id: session.id },
        data: { expectedCashCents: summary.expectedCashCents },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: type === "CASH_IN" ? "cash_movement.cash_in" : "cash_movement.cash_out",
          entityType: "CashMovement",
          entityId: movement.id,
          metadata: {
            sessionId: session.id,
            type,
            amountCents,
            reason,
            expectedCashCents: summary.expectedCashCents,
          } satisfies Prisma.InputJsonValue,
        },
      });

      return { movementId: movement.id, expectedCashCents: summary.expectedCashCents };
    });

    return { ok: true, data: result };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("NOT_FOUND:")) {
      return { ok: false, code: "NOT_FOUND", statusCode: 404, error: error.message.slice(10) };
    }
    return { ok: false, error: "No pudimos registrar el movimiento de efectivo." };
  }
}

export async function executeReprintShiftZ(
  ctx: TenantSessionContext,
  input: ReprintShiftZInput,
): Promise<CashActionResult<{ printJobId: string }>> {
  if (!resolveCashAuthority(ctx).canOperateCash) {
    return { ok: false, code: "FORBIDDEN", statusCode: 403, error: "Sin permisos para reimprimir cortes" };
  }

  const jobId = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    const session = await tx.posSession.findFirst({
      where: { id: input.sessionId, locationId: ctx.location.id, state: PosSessionState.CLOSED },
      include: {
        terminalConfig: { select: { name: true } },
        openedByUser: { select: { name: true } },
        closedByUser: { select: { name: true } },
      },
    });
    if (!session) return null;

    const receiptPrinter = await tx.kitchenPrinter.findFirst({
      where: { locationId: ctx.location.id, useType: PrinterUseType.RECEIPT, isActive: true },
      orderBy: { createdAt: "asc" },
    });
    const summary = await computeSessionSummaryFromTx(tx, session.id, session.openingCashCents);
    const paper = receiptPrinter?.paperSize === PrinterPaperSize.MM_58 ? "58mm" : "80mm";

    const ticket = buildCashShiftTicket(
      buildShiftTicketData({
        businessName: ctx.organization.name,
        branchName: ctx.location.name,
        terminalName: session.terminalConfig.name,
        shiftId: session.id,
        shiftCode: session.code,
        openedBy: session.openedByUser.name,
        closedBy: session.closedByUser?.name ?? null,
        openedAt: session.openedAt,
        closedAt: session.closedAt,
        timeZone: ctx.location.timezone,
        summary,
        expectedCashCents: session.expectedCashCents,
        actualCashCents: session.closingCashCents,
        differenceCents: session.closingDiffCents,
        notes: session.closingNotes,
        footerText: "REIMPRESION DE CORTE DE CAJA",
      }),
      paper,
    );

    const job = await tx.printJob.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        printerId: receiptPrinter?.id ?? null,
        jobType: PrintJobType.SHIFT_CLOSE,
        status: PrintJobStatus.PENDING,
        payloadText: ticket.text,
        escposBase64: bufferToBase64(generateEscPosBuffer({ text: ticket.text, cut: true, openCashDrawer: false })),
      },
      select: { id: true },
    });
    return job.id;
  });

  if (!jobId) {
    return { ok: false, code: "NOT_FOUND", statusCode: 404, error: "Corte cerrado no encontrado" };
  }
  return { ok: true, data: { printJobId: jobId } };
}
