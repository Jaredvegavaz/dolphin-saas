import { getTenantDb } from "@dolphin/db";
import { getTodayDateString, getZonedDateRange } from "@dolphin/domain";
import type { BranchSales } from "@/lib/branch-sales-periods";
import type { TenantSessionContext } from "@/lib/session";
import { shiftCalendarDate } from "@/schemas/finance";

/** Sales of every branch this person can open. Empty when there is only one to look at. */
export async function getBranchSales(
  ctx: TenantSessionContext,
  now: Date = new Date(),
): Promise<BranchSales[]> {
  if (ctx.locations.length < 2) return [];
  const db = getTenantDb(ctx.tenantCtx);

  /** One query per period: each branch counts from its own midnight. */
  async function soldSince(startOf: (today: string) => string): Promise<Map<string, number>> {
    const rows = await db.posOrder.groupBy({
      by: ["locationId"],
      where: {
        isRefund: false,
        state: { in: ["PAID", "POSTED"] },
        OR: ctx.locations.flatMap(({ id, timezone }) => {
          const date = startOf(getTodayDateString(timezone, now));
          const { start } = getZonedDateRange(date, timezone);
          return [
            { locationId: id, paidAt: { gte: start } },
            { locationId: id, paidAt: null, createdAt: { gte: start } },
          ];
        }),
      },
      _sum: { totalCents: true, tipCents: true },
    });
    return new Map(
      rows.map((row) => [row.locationId, (row._sum.totalCents ?? 0) - (row._sum.tipCents ?? 0)]),
    );
  }

  const [day, week, month] = await Promise.all([
    soldSince((today) => today),
    soldSince((today) => shiftCalendarDate(today, -6)),
    soldSince((today) => `${today.slice(0, 7)}-01`),
  ]);
  return ctx.locations.map(({ id, name, isOpen }) => ({
    id,
    name,
    isOpen,
    cents: { day: day.get(id) ?? 0, week: week.get(id) ?? 0, month: month.get(id) ?? 0 },
  }));
}
