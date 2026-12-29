import type { getTenantDb } from "@dolphin/db";
import { readStoredCents } from "@/components/cash/closing-summary";
import { formatMxn } from "@/components/pos/types";
import { adjustmentTitle, describeAdjustment } from "./order-timeline";

/** Money the owner did not receive, told in one line: what, who, why and who allowed it. */
export interface MoneyEvent {
  id: string;
  atIso: string;
  title: string;
  detail: string;
}

export interface DayMoneyEvents {
  events: MoneyEvent[];
  voidedDishes: { count: number; totalCents: number };
  discountCents: number;
}

/** Cancellations, discounts, refunds and register differences of one branch in one day. */
export async function getDayMoneyEvents(
  db: ReturnType<typeof getTenantDb>,
  locationId: string,
  { start, end }: { start: Date; end: Date },
): Promise<DayMoneyEvents> {
  const createdAt = { gte: start, lte: end };
  const [adjustments, differences, closings] = await Promise.all([
    db.orderAdjustment.findMany({
      where: { locationId, createdAt },
      select: {
        id: true,
        kind: true,
        createdAt: true,
        description: true,
        amountCents: true,
        discountBps: true,
        reason: true,
        order: { select: { orderNumber: true, table: { select: { name: true } } } },
        employee: { select: { fullName: true } },
        user: { select: { name: true } },
        approvedByEmployee: { select: { fullName: true } },
      },
    }),
    db.cashMovement.findMany({
      where: {
        locationId,
        createdAt,
        type: { in: ["OPENING_DIFF", "CLOSING_DIFF"] },
        amountCents: { not: 0 },
      },
      select: {
        id: true,
        type: true,
        createdAt: true,
        amountCents: true,
        employee: { select: { fullName: true } },
        createdByUser: { select: { name: true } },
      },
    }),
    db.posSession.findMany({
      where: { locationId, closedAt: { gte: start, lte: end } },
      select: {
        id: true,
        closedAt: true,
        closingSummaryJson: true,
        closedByUser: { select: { name: true } },
      },
    }),
  ]);

  const orderEvents = adjustments.map((row) => {
    const adjustment = {
      at: row.createdAt,
      kind: row.kind,
      actorName: row.employee?.fullName ?? row.user?.name ?? null,
      description: row.description,
      amountCents: row.amountCents,
      discountBps: row.discountBps,
      reason: row.reason,
      approvedByName: row.approvedByEmployee?.fullName ?? null,
    };
    return {
      id: row.id,
      atIso: row.createdAt.toISOString(),
      title: adjustmentTitle(adjustment),
      detail: [row.order.table?.name ?? row.order.orderNumber, describeAdjustment(adjustment)]
        .filter(Boolean)
        .join(" · "),
    };
  });
  const cashEvents = differences.map((row) => {
    const amount = formatMxn(Math.abs(row.amountCents));
    const moment = row.type === "CLOSING_DIFF" ? "al cerrar la caja" : "al abrir la caja";
    const person = row.employee?.fullName ?? row.createdByUser?.name;
    return {
      id: row.id,
      atIso: row.createdAt.toISOString(),
      title: `${row.amountCents < 0 ? "Faltaron" : "Sobraron"} ${amount} ${moment}`,
      detail: person ? `Contó ${person}` : "",
    };
  });

  const terminalEvents = closings.flatMap((shift) => {
    const report = readStoredCents(shift.closingSummaryJson, "terminalReportCents");
    const expected = readStoredCents(shift.closingSummaryJson, "terminalExpectedCents");
    if (report === null || expected === null || report === expected || !shift.closedAt) return [];
    const amount = formatMxn(Math.abs(report - expected));
    return [
      {
        id: `terminal-${shift.id}`,
        atIso: shift.closedAt.toISOString(),
        title: `La terminal de tarjetas dice ${amount} ${report > expected ? "más" : "menos"} que Dolphin`,
        detail: shift.closedByUser ? `Cerró ${shift.closedByUser.name}` : "",
      },
    ];
  });

  const dishVoids = adjustments.filter((row) => row.kind === "DISH_VOID");
  const total = (rows: readonly { amountCents: number }[]) =>
    rows.reduce((sum, row) => sum + row.amountCents, 0);
  return {
    events: [...orderEvents, ...cashEvents, ...terminalEvents].sort((a, b) => b.atIso.localeCompare(a.atIso)),
    voidedDishes: { count: dishVoids.length, totalCents: total(dishVoids) },
    discountCents: total(adjustments.filter((row) => row.kind === "DISCOUNT")),
  };
}
