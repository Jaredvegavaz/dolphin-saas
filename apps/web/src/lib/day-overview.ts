import { getTenantDb } from "@dolphin/db";
import {
  computeDaySales,
  computeHourlySales,
  getTodayDateString,
  getZonedDateRange,
  getZonedHour,
  type DaySalesTotals,
} from "@dolphin/domain";
import { getDayMoneyEvents, type DayMoneyEvents } from "@/lib/day-money-events";
import type { TenantSessionContext } from "@/lib/session";
import { shiftCalendarDate } from "@/schemas/finance";

export interface DayWaiter {
  id: string;
  name: string;
  openTables: number;
  billsCount: number;
  salesCents: number;
  tipCents: number;
}

export interface DayOverview {
  /** Hour of the branch right now, 0 to 23. */
  currentHour: number;
  today: DaySalesTotals;
  todayByHour: number[];
  /** Same weekday, last week. Null when the branch sold nothing that day. */
  lastWeek: {
    /** Its sales up to this same time, so that a morning is not compared with a whole day. */
    untilNow: DaySalesTotals;
    byHour: number[];
  } | null;
  /** Whole bills nobody paid. */
  cancelled: { count: number; totalCents: number };
  money: DayMoneyEvents;
  waiters: DayWaiter[];
}

const WEEK_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Sales of the active branch today. Only for people who can close a shift. */
export async function getDayOverview(
  ctx: TenantSessionContext,
  now: Date = new Date(),
): Promise<DayOverview> {
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;
  const timeZone = ctx.location.timezone;
  const todayStr = getTodayDateString(timeZone, now);
  const today = getZonedDateRange(todayStr, timeZone);
  const lastWeek = getZonedDateRange(shiftCalendarDate(todayStr, -WEEK_DAYS), timeZone);

  const soldBetween = ({ start, end }: { start: Date; end: Date }) => ({
    locationId,
    state: { in: ["PAID" as const, "POSTED" as const] },
    OR: [
      { paidAt: { gte: start, lte: end } },
      { paidAt: null, createdAt: { gte: start, lte: end } },
    ],
  });
  const saleFields = {
    isRefund: true,
    totalCents: true,
    tipCents: true,
    paidAt: true,
    createdAt: true,
  } as const;
  const operatorField = {
    operatorEmployee: { select: { id: true, fullName: true } },
  } as const;

  const [todayRows, lastWeekRows, cancelled, openBills, money] = await Promise.all([
    db.posOrder.findMany({
      where: soldBetween(today),
      select: { ...saleFields, ...operatorField },
    }),
    db.posOrder.findMany({ where: soldBetween(lastWeek), select: saleFields }),
    db.posOrder.aggregate({
      where: {
        locationId,
        state: "CANCELLED",
        totalCents: { gt: 0 },
        updatedAt: { gte: today.start, lte: today.end },
      },
      _count: true,
      _sum: { totalCents: true },
    }),
    db.posOrder.findMany({
      where: { locationId, state: "DRAFT", isRefund: false, tableId: { not: null } },
      select: { tableId: true, ...operatorField },
    }),
    getDayMoneyEvents(db, locationId, today),
  ]);

  const withSoldAt = <Row extends { paidAt: Date | null; createdAt: Date }>(row: Row) => ({
    ...row,
    soldAt: row.paidAt ?? row.createdAt,
  });
  const todayOrders = todayRows.map(withSoldAt);
  const lastWeekOrders = lastWeekRows.map(withSoldAt);
  const sameTimeLastWeek = new Date(now.getTime() - WEEK_DAYS * DAY_MS);

  return {
    currentHour: getZonedHour(now, timeZone),
    today: computeDaySales(todayOrders),
    todayByHour: computeHourlySales(todayOrders, timeZone),
    lastWeek: lastWeekOrders.some((order) => !order.isRefund)
      ? {
          untilNow: computeDaySales(
            lastWeekOrders.filter((order) => order.soldAt <= sameTimeLastWeek),
          ),
          byHour: computeHourlySales(lastWeekOrders, timeZone),
        }
      : null,
    cancelled: { count: cancelled._count, totalCents: cancelled._sum.totalCents ?? 0 },
    money,
    waiters: summarizeWaiters(todayOrders, openBills),
  };
}

interface ServedBy {
  operatorEmployee: { id: string; fullName: string } | null;
}

function summarizeWaiters(
  sold: ReadonlyArray<ServedBy & Parameters<typeof computeDaySales>[0][number]>,
  open: ReadonlyArray<ServedBy & { tableId: string | null }>,
): DayWaiter[] {
  const people = new Map<string, string>();
  for (const { operatorEmployee } of [...sold, ...open]) {
    if (operatorEmployee) people.set(operatorEmployee.id, operatorEmployee.fullName);
  }
  return [...people]
    .map(([id, name]) => {
      const totals = computeDaySales(sold.filter((order) => order.operatorEmployee?.id === id));
      const tables = new Set(
        open.filter((bill) => bill.operatorEmployee?.id === id).map((bill) => bill.tableId),
      );
      return {
        id,
        name,
        openTables: tables.size,
        billsCount: totals.billsCount,
        salesCents: totals.salesCents,
        tipCents: totals.tipCents,
      };
    })
    .sort((a, b) => b.salesCents - a.salesCents || a.name.localeCompare(b.name));
}
