import type { Metadata } from "next";
import { getTenantDb, PosOrderState, PosSessionState } from "@dolphin/db";
import { getDailyOrderNumberDateRange } from "@dolphin/domain";
import { buildCashShiftTicket } from "@dolphin/printing";
import { readStoredCents } from "@/components/cash/closing-summary";
import { CashDeskClient } from "@/components/cash/CashDeskClient";
import {
  buildShiftTicketData,
  computeSessionSummaryFromTx,
  resolveCashAuthority,
} from "@/components/cash/cash-server-helpers";
import type {
  ActiveCashSessionItem,
  ClosedCashSessionItem,
  PosTerminalItem,
} from "@/components/cash/types";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Caja",
};

export const dynamic = "force-dynamic";

function extractStoredTicketText(json: unknown): string | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const candidate = (json as Record<string, unknown>).ticketText;
  return typeof candidate === "string" ? candidate : null;
}

function extractStoredOrdersCount(json: unknown): number {
  if (!json || typeof json !== "object" || Array.isArray(json)) return 0;
  const candidate = (json as Record<string, unknown>).ordersCount;
  return typeof candidate === "number" ? candidate : 0;
}

export default async function CashPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/caja");
  const db = getTenantDb(ctx.tenantCtx);
  const authority = resolveCashAuthority(ctx);

  const [terminals, openSessions, closedSessions] = await Promise.all([
    db.posTerminalConfig.findMany({
      where: { locationId: ctx.location.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    db.posSession.findMany({
      where: {
        locationId: ctx.location.id,
        state: { not: PosSessionState.CLOSED },
      },
      include: {
        terminalConfig: { select: { name: true } },
        openedByUser: { select: { name: true } },
        currentOperatorEmployee: { select: { fullName: true } },
        cashMovements: {
          orderBy: { createdAt: "desc" },
          include: {
            employee: { select: { fullName: true } },
            createdByUser: { select: { name: true } },
          },
        },
      },
    }),
    db.posSession.findMany({
      where: {
        locationId: ctx.location.id,
        state: PosSessionState.CLOSED,
      },
      include: {
        terminalConfig: { select: { name: true } },
        openedByUser: { select: { name: true } },
        closedByUser: { select: { name: true } },
      },
      orderBy: { closedAt: "desc" },
      take: 25,
    }),
  ]);

  const terminalItems: PosTerminalItem[] = await Promise.all(
    terminals.map(async (terminal) => {
      const openSession = openSessions.find(
        (s) => s.terminalConfigId === terminal.id,
      );
      const lastClosed = closedSessions.find(
        (s) => s.terminalConfigId === terminal.id,
      );

      let activeSession: ActiveCashSessionItem | null = null;
      if (openSession) {
        const dayRange = getDailyOrderNumberDateRange(
          ctx.location.timezone,
          openSession.openedAt,
        );
        const [draftOrdersCount, managerLiveSummary] = await Promise.all([
          db.posOrder.count({
            where: {
              locationId: ctx.location.id,
              state: PosOrderState.DRAFT,
              OR: [
                { sessionId: openSession.id },
                { createdAt: { gte: dayRange.start, lte: dayRange.end } },
              ],
            },
          }),
          authority.isManager
            ? computeSessionSummaryFromTx(
                db,
                openSession.id,
                openSession.openingCashCents,
              )
            : Promise.resolve(null),
        ]);

        activeSession = {
          id: openSession.id,
          code: openSession.code,
          state: openSession.state,
          terminalConfigId: openSession.terminalConfigId,
          terminalName: openSession.terminalConfig.name,
          openedAt: openSession.openedAt.toISOString(),
          openedByName: openSession.openedByUser.name,
          operatorName: openSession.currentOperatorEmployee?.fullName ?? null,
          openingCashCents: openSession.openingCashCents,
          openingNotes: openSession.openingNotes,
          movements: openSession.cashMovements.map((m) => ({
            id: m.id,
            type: m.type,
            amountCents: m.amountCents,
            reason: m.reason,
            employeeName: m.employee?.fullName ?? null,
            createdByName: m.createdByUser?.name ?? null,
            createdAt: m.createdAt.toISOString(),
          })),
          draftOrdersCount,
          managerLiveSummary,
        };
      }

      return {
        id: terminal.id,
        name: terminal.name,
        mode: terminal.mode,
        cashControlEnabled: terminal.cashControlEnabled,
        maxClosingDiffCents: terminal.maxClosingDiffCents,
        suggestedFloatCents: lastClosed?.closingCashCents ?? 0,
        activeSession,
      };
    }),
  );

  const closedHistory: ClosedCashSessionItem[] = await Promise.all(
    closedSessions.map(async (session) => {
      const summary = await computeSessionSummaryFromTx(
        db,
        session.id,
        session.openingCashCents,
      );
      const storedText = extractStoredTicketText(session.closingSummaryJson);
      const ticketText =
        storedText ??
        buildCashShiftTicket(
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
          }),
          "80mm",
        ).text;

      return {
        id: session.id,
        code: session.code,
        terminalConfigId: session.terminalConfigId,
        terminalName: session.terminalConfig.name,
        openedAt: session.openedAt.toISOString(),
        closedAt: (session.closedAt ?? session.updatedAt).toISOString(),
        openedByName: session.openedByUser.name,
        closedByName: session.closedByUser?.name ?? null,
        openingCashCents: session.openingCashCents,
        expectedCashCents: session.expectedCashCents,
        closingCashCents: session.closingCashCents ?? 0,
        closingDiffCents: session.closingDiffCents ?? 0,
        closingNotes: session.closingNotes,
        summary,
        ordersCount: extractStoredOrdersCount(session.closingSummaryJson),
        terminalReportCents: readStoredCents(session.closingSummaryJson, "terminalReportCents"),
        ticketText,
      };
    }),
  );

  return (
    <CashDeskClient
      timeZone={ctx.location.timezone}
      terminals={terminalItems}
      closedHistory={closedHistory}
      canOperateCash={authority.canOperateCash}
      isManager={authority.isManager}
    />
  );
}
