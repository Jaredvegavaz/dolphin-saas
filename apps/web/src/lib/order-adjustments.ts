import {
  createId,
  type OrderAdjustmentKind,
  type TenantTxClient,
} from "@dolphin/db";
import type { TenantSessionContext } from "./session";

export interface OrderAdjustmentInput {
  orderId: string;
  kind: OrderAdjustmentKind;
  orderLineId?: string | null;
  refundOrderId?: string;
  description?: string | null;
  amountCents: number;
  discountBps?: number;
  wasCooked?: boolean;
  reason: string | null;
  approvedByEmployeeId: string | null;
}

/** Leaves in writing that a bill became cheaper. Every way of doing it must pass through here. */
export async function recordOrderAdjustment(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  input: OrderAdjustmentInput,
): Promise<void> {
  await tx.orderAdjustment.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      employeeId: ctx.operator?.employeeId ?? null,
      userId: ctx.actorUserId,
      ...input,
    },
  });
}

/** What is still owed for the dishes: without tips or rounding. */
export async function readBillCents(
  tx: TenantTxClient,
  orderId: string,
): Promise<{ billCents: number; paidCents: number }> {
  const order = await tx.posOrder.findFirstOrThrow({
    where: { id: orderId },
    select: {
      totalCents: true,
      tipCents: true,
      roundingDiffCents: true,
      payments: {
        where: { status: "DONE", isChange: false },
        select: { amountCents: true, tipCents: true },
      },
    },
  });
  return {
    billCents: order.totalCents - order.tipCents - order.roundingDiffCents,
    paidCents: order.payments.reduce((sum, p) => sum + p.amountCents - p.tipCents, 0),
  };
}

/** Thrown inside a transaction so nothing is kept; its message is for the person. */
export class OrderRuleError extends Error {}

/** A bill with part already paid cannot end up costing less than what was paid. */
export function assertStillCoversPayments(bill: { billCents: number; paidCents: number }): void {
  if (bill.paidCents > 0 && bill.billCents < bill.paidCents) {
    throw new OrderRuleError(
      "La cuenta ya tiene un pago mayor a lo que quedaría. Cóbrala y haz una devolución.",
    );
  }
}
