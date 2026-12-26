/** The owner's day: what was sold, when, in which branch and what is left after the food cost. */

/** Sales of one branch in one hour, in the branch's own time. */
export interface HourlySalesRow {
  locationId: string;
  /** YYYY-MM-DD */
  day: string;
  hour: number;
  /** Whether it was sold before the time it is right now; used to compare a day still running. */
  isBeforeNow: boolean;
  orders: number;
  /** With taxes, without tips. */
  salesCents: number;
  refundsCents: number;
  tipsCents: number;
  /** Without taxes and after refunds. */
  netExclCents: number;
}

export interface DayCostRow {
  locationId: string;
  costCents: number;
  /** Dishes sold without a cost in the menu: their cost is missing from the total. */
  dishesWithoutCost: string[];
}

export interface DayTotals {
  orders: number;
  /** After refunds, with taxes and without tips. */
  salesCents: number;
  refundsCents: number;
  tipsCents: number;
  averageTicketCents: number;
  /** Sales without taxes minus the cost of the dishes. Rent and payroll are not here. */
  profitCents: number;
  marginPct: number | null;
}

export interface SalesComparison {
  salesCents: number;
  changePct: number | null;
}

export interface HourPoint {
  hour: number;
  salesCents: number;
  lastWeekCents: number;
}

export interface BusyHour {
  /** 0 is Monday. */
  weekday: number;
  hour: number;
  averageCents: number;
}

export interface BranchDay {
  locationId: string;
  name: string;
  totals: DayTotals;
  lastWeek: SalesComparison;
  hasMissingCosts: boolean;
}

export interface OwnerDayReport {
  totals: DayTotals;
  /** Same weekday of last week, up to the same time when the day is still running. */
  lastWeek: SalesComparison;
  lastWeekFullDayCents: number;
  hours: HourPoint[];
  busyHours: BusyHour[];
  /** Days with sales behind `busyHours`. */
  busyDays: number;
  branches: BranchDay[];
  dishesWithoutCost: string[];
}

/** Weeks behind the "best hours". */
export const BUSY_WEEKS = 4;

export function shiftIsoDate(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 0 is Monday. */
export function getWeekday(isoDate: string): number {
  return (new Date(`${isoDate}T00:00:00.000Z`).getUTCDay() + 6) % 7;
}

export function computeChangePct(current: number, previous: number): number | null {
  return previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
}

const sum = <T>(rows: readonly T[], pick: (row: T) => number) =>
  rows.reduce((total, row) => total + pick(row), 0);
const netSales = (row: HourlySalesRow) => row.salesCents - row.refundsCents;

function computeTotals(rows: readonly HourlySalesRow[], costs: readonly DayCostRow[]): DayTotals {
  const orders = sum(rows, (row) => row.orders);
  const netExclCents = sum(rows, (row) => row.netExclCents);
  const profitCents = netExclCents - sum(costs, (row) => row.costCents);
  return {
    orders,
    salesCents: sum(rows, netSales),
    refundsCents: sum(rows, (row) => row.refundsCents),
    tipsCents: sum(rows, (row) => row.tipsCents),
    averageTicketCents:
      orders > 0 ? Math.round(sum(rows, (row) => row.salesCents) / orders) : 0,
    profitCents,
    marginPct: netExclCents > 0 ? Math.round((profitCents / netExclCents) * 100) : null,
  };
}

function computeBusyHours(rows: readonly HourlySalesRow[]): {
  busyHours: BusyHour[];
  busyDays: number;
} {
  const daysByWeekday = new Map<number, Set<string>>();
  const totals = new Map<string, BusyHour>();
  for (const row of rows) {
    const weekday = getWeekday(row.day);
    daysByWeekday.set(weekday, (daysByWeekday.get(weekday) ?? new Set()).add(row.day));
    const key = `${weekday}|${row.hour}`;
    const cell = totals.get(key) ?? { weekday, hour: row.hour, averageCents: 0 };
    cell.averageCents += netSales(row);
    totals.set(key, cell);
  }
  return {
    // Averaged over the days that did sell: a day closed for rest is not a bad day.
    busyHours: [...totals.values()]
      .map((cell) => ({
        ...cell,
        averageCents: Math.round(cell.averageCents / daysByWeekday.get(cell.weekday)!.size),
      }))
      .filter((cell) => cell.averageCents > 0)
      .sort((a, b) => b.averageCents - a.averageCents),
    busyDays: sum([...daysByWeekday.values()], (days) => days.size),
  };
}

export function buildOwnerDayReport(input: {
  day: string;
  /** The day is not over, so it is compared with last week up to this same time. */
  isRunning: boolean;
  branches: readonly { id: string; name: string }[];
  /** Null: every branch together. */
  selectedBranchId: string | null;
  rows: readonly HourlySalesRow[];
  costs: readonly DayCostRow[];
}): OwnerDayReport {
  const lastWeekDay = shiftIsoDate(input.day, -7);
  const compare = (current: number, rows: readonly HourlySalesRow[]): SalesComparison => {
    const salesCents = sum(
      rows.filter((row) => row.day === lastWeekDay && (!input.isRunning || row.isBeforeNow)),
      netSales,
    );
    return { salesCents, changePct: computeChangePct(current, salesCents) };
  };

  const branches = input.branches.map(({ id, name }) => {
    const own = input.rows.filter((row) => row.locationId === id);
    const costs = input.costs.filter((row) => row.locationId === id);
    const totals = computeTotals(
      own.filter((row) => row.day === input.day),
      costs,
    );
    return {
      locationId: id,
      name,
      totals,
      lastWeek: compare(totals.salesCents, own),
      hasMissingCosts: costs.some((row) => row.dishesWithoutCost.length > 0),
    };
  });

  const inScope = (row: { locationId: string }) =>
    input.selectedBranchId === null || row.locationId === input.selectedBranchId;
  const rows = input.rows.filter(inScope);
  const costs = input.costs.filter(inScope);
  const today = rows.filter((row) => row.day === input.day);
  const lastWeek = rows.filter((row) => row.day === lastWeekDay);
  const totals = computeTotals(today, costs);

  const sold = [...today, ...lastWeek].map((row) => row.hour);
  const first = Math.min(...sold);
  const hours = sold.length === 0 ? [] : Array.from(
    { length: Math.max(...sold) - first + 1 },
    (_, index) => {
      const hour = first + index;
      return {
        hour,
        salesCents: sum(today.filter((row) => row.hour === hour), netSales),
        lastWeekCents: sum(lastWeek.filter((row) => row.hour === hour), netSales),
      };
    },
  );

  return {
    totals,
    lastWeek: compare(totals.salesCents, rows),
    lastWeekFullDayCents: sum(lastWeek, netSales),
    hours,
    ...computeBusyHours(rows.filter((row) => row.day < input.day)),
    branches: branches.sort((a, b) => b.totals.salesCents - a.totals.salesCents),
    dishesWithoutCost: [...new Set(costs.flatMap((row) => row.dishesWithoutCost))].sort(),
  };
}
