import { addCents, type Cents } from "../money/index";

export interface DaySalesOrder {
  soldAt: Date;
  isRefund: boolean;
  /** Everything the customer paid, tip included. */
  totalCents: Cents;
  tipCents: Cents;
}

export interface DaySalesTotals {
  /** What was sold, without tips and after refunds: the same figure as the shift reports. */
  salesCents: Cents;
  tipCents: Cents;
  billsCount: number;
  /** Of what each bill was charged, refunds aside. */
  averageCents: Cents;
  refundsCount: number;
  refundsCents: Cents;
}

export const HOURS_IN_DAY = 24;

function saleCents(order: DaySalesOrder): Cents {
  return order.totalCents - order.tipCents;
}

export function computeDaySales(orders: readonly DaySalesOrder[]): DaySalesTotals {
  let salesCents: Cents = 0;
  let tipCents: Cents = 0;
  let refundsCents: Cents = 0;
  let billsCount = 0;
  let refundsCount = 0;

  for (const order of orders) {
    if (order.isRefund) {
      refundsCount += 1;
      refundsCents = addCents(refundsCents, Math.abs(order.totalCents));
      continue;
    }
    billsCount += 1;
    salesCents = addCents(salesCents, saleCents(order));
    tipCents = addCents(tipCents, order.tipCents);
  }

  return {
    salesCents: salesCents - refundsCents,
    tipCents,
    billsCount,
    averageCents: billsCount === 0 ? 0 : Math.round(salesCents / billsCount),
    refundsCount,
    refundsCents,
  };
}

/** Sales of each hour of the day, 0 to 23, on the branch's own clock. */
export function computeHourlySales(
  orders: readonly DaySalesOrder[],
  timeZone: string,
): Cents[] {
  const hours: Cents[] = Array.from({ length: HOURS_IN_DAY }, () => 0);
  for (const order of orders) {
    if (order.isRefund) continue;
    const hour = getZonedHour(order.soldAt, timeZone);
    hours[hour] = addCents(hours[hour] ?? 0, saleCents(order));
  }
  return hours;
}

export function getZonedHour(date: Date, timeZone: string): number {
  const text = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return Number.parseInt(text, 10);
}

/** Change against a previous amount in basis points; null when there is nothing to compare with. */
export function computeChangeBps(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) * 10_000) / previous);
}
