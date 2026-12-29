import type { PosOrderDetailDto } from "./types";

interface Balance extends Pick<
  PosOrderDetailDto,
  "totalCents" | "tipCents" | "roundingDiffCents"
> {
  payments: readonly {
    status: string;
    isChange: boolean;
    amountCents: number;
    tipCents: number;
  }[];
}

/** What the dishes cost, how much of it is already paid, and what is left to charge. */
export function readOrderBalance(order: Balance): {
  billCents: number;
  paidCents: number;
  pendingCents: number;
} {
  const billCents = Math.max(0, order.totalCents - order.tipCents - order.roundingDiffCents);
  const paidCents = order.payments
    .filter((payment) => payment.status === "DONE" && !payment.isChange)
    .reduce((sum, payment) => sum + payment.amountCents - payment.tipCents, 0);
  return { billCents, paidCents, pendingCents: Math.max(0, billCents - paidCents) };
}
