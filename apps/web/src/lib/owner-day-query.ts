import { Prisma, withTenantTransaction, type TenantTxClient } from "@dolphin/db";
import { getTodayDateString, getZonedDateRange } from "@dolphin/domain";
import {
  BUSY_WEEKS,
  buildOwnerDayReport,
  computeChangePct,
  shiftIsoDate,
  type DayCostRow,
  type HourlySalesRow,
  type OwnerDayReport,
} from "./owner-day";
import type { TenantSessionContext } from "./session";

interface SalesScope {
  organizationId: string;
  locationIds: string[];
  from: string;
  to: string;
  now: Date;
}

/** Prisma saves UTC without a zone, so the time is read as UTC and then moved to the branch. */
const LOCAL_TIME = Prisma.sql`(COALESCE(o."paidAt", o."createdAt") AT TIME ZONE 'UTC' AT TIME ZONE l."timezone")`;

/** A paid order of the period. The dates in UTC let the index work; the local day decides. */
function soldBetween({ organizationId, locationIds, from, to }: SalesScope): Prisma.Sql {
  const start = getZonedDateRange(shiftIsoDate(from, -1), "UTC").start;
  const end = getZonedDateRange(shiftIsoDate(to, 1), "UTC").end;
  return Prisma.sql`
    o."organizationId" = ${organizationId}
    AND o."locationId" IN (${Prisma.join(locationIds)})
    AND o."state" IN ('PAID', 'POSTED')
    AND (o."paidAt" BETWEEN ${start} AND ${end}
      OR (o."paidAt" IS NULL AND o."createdAt" BETWEEN ${start} AND ${end}))
    AND ${LOCAL_TIME}::date BETWEEN ${from}::date AND ${to}::date`;
}

function loadHourlySales(tx: TenantTxClient, scope: SalesScope): Promise<HourlySalesRow[]> {
  return tx.$queryRaw<HourlySalesRow[]>`
    SELECT s."locationId", s."day", s."hour", s."isBeforeNow",
      (COUNT(*) FILTER (WHERE NOT s."isRefund"))::int AS "orders",
      COALESCE(SUM(s."amount") FILTER (WHERE NOT s."isRefund"), 0)::float8 AS "salesCents",
      COALESCE(-SUM(s."amount") FILTER (WHERE s."isRefund"), 0)::float8 AS "refundsCents",
      SUM(s."tipCents")::float8 AS "tipsCents",
      SUM(s."subtotalExclCents")::float8 AS "netExclCents"
    FROM (
      SELECT o."locationId", o."isRefund", o."tipCents", o."subtotalExclCents",
        o."totalCents" - o."tipCents" AS "amount",
        to_char(${LOCAL_TIME}, 'YYYY-MM-DD') AS "day",
        EXTRACT(HOUR FROM ${LOCAL_TIME})::int AS "hour",
        ${LOCAL_TIME}::time <= (${scope.now}::timestamptz AT TIME ZONE l."timezone")::time
          AS "isBeforeNow"
      FROM "PosOrder" o JOIN "Location" l ON l."id" = o."locationId"
      WHERE ${soldBetween(scope)}
    ) s
    GROUP BY 1, 2, 3, 4`;
}

/** What the dishes cost on the day they were sold. A combo costs what its dishes cost. */
function loadDayCosts(tx: TenantTxClient, scope: SalesScope): Promise<DayCostRow[]> {
  return tx.$queryRaw<DayCostRow[]>`
    SELECT o."locationId",
      COALESCE(ROUND(SUM(d."qty" * d."unitCostCents")), 0)::float8 AS "costCents",
      COALESCE(
        array_agg(DISTINCT d."productNameSnapshot")
          FILTER (WHERE d."unitCostCents" IS NULL AND d."qty" > 0),
        '{}'
      ) AS "dishesWithoutCost"
    FROM "PosOrder" o
      JOIN "Location" l ON l."id" = o."locationId"
      JOIN "PosOrderLine" d ON d."orderId" = o."id"
    WHERE ${soldBetween(scope)}
      AND NOT EXISTS (SELECT 1 FROM "PosOrderLine" c WHERE c."comboParentLineId" = d."id")
    GROUP BY 1`;
}

/** Only for whoever may see the finances of every branch; the page checks it. */
export async function loadOwnerDayReport(
  ctx: TenantSessionContext,
  input: { day: string; selectedBranchId: string | null },
): Promise<OwnerDayReport> {
  const scope: SalesScope = {
    organizationId: ctx.organization.id,
    locationIds: ctx.locations.map((location) => location.id),
    from: shiftIsoDate(input.day, -7 * BUSY_WEEKS),
    to: input.day,
    now: new Date(),
  };
  const [rows, costs] = await withTenantTransaction(ctx.tenantCtx, async (tx) => [
    await loadHourlySales(tx, scope),
    await loadDayCosts(tx, { ...scope, from: input.day }),
  ]);
  return buildOwnerDayReport({
    ...input,
    isRunning: input.day === getTodayDateString(ctx.location.timezone, scope.now),
    branches: ctx.locations.map(({ id, name }) => ({ id, name })),
    rows,
    costs,
  });
}

export interface SalesPulse {
  salesCents: number;
  orders: number;
  lastWeekCents: number;
  changePct: number | null;
}

/** Today in every branch against last week at this time, for the home page. */
export async function loadSalesPulse(ctx: TenantSessionContext): Promise<SalesPulse> {
  const now = new Date();
  const today = getTodayDateString(ctx.location.timezone, now);
  const lastWeekDay = shiftIsoDate(today, -7);
  const scope = {
    organizationId: ctx.organization.id,
    locationIds: ctx.locations.map((location) => location.id),
    now,
  };
  const [current, previous] = await withTenantTransaction(ctx.tenantCtx, async (tx) => [
    await loadHourlySales(tx, { ...scope, from: today, to: today }),
    await loadHourlySales(tx, { ...scope, from: lastWeekDay, to: lastWeekDay }),
  ]);
  const net = (rows: readonly HourlySalesRow[]) =>
    rows.reduce((total, row) => total + row.salesCents - row.refundsCents, 0);
  const salesCents = net(current);
  const lastWeekCents = net(previous.filter((row) => row.isBeforeNow));
  return {
    salesCents,
    orders: current.reduce((total, row) => total + row.orders, 0),
    lastWeekCents,
    changePct: computeChangePct(salesCents, lastWeekCents),
  };
}
