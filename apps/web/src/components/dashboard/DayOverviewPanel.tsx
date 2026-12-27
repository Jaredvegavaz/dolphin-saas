import type { ReactNode } from "react";
import { computeChangeBps } from "@dolphin/domain";
import { formatCurrency, formatPercentFromBps } from "@dolphin/i18n";
import { cn, GlassPanel } from "@dolphin/ui";
import type { DayOverview } from "@/lib/day-overview";
import { SalesByHourChart } from "./SalesByHourChart";

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** "12% más que el martes pasado a esta hora", or what the figure is when it cannot be compared. */
function describeChange(
  current: number,
  previous: number | undefined,
  weekday: string,
  fallback: string,
): string {
  const change = previous === undefined ? null : computeChangeBps(current, previous);
  if (change === null) return fallback;
  if (change === 0) return `Igual que el ${weekday} pasado`;
  const amount = formatPercentFromBps(Math.abs(change), { decimals: 0 });
  return `${amount} ${change > 0 ? "más" : "menos"} que el ${weekday} pasado`;
}

export function DayFigures({ day, weekday }: { day: DayOverview; weekday: string }) {
  const { today, cancelled } = day;
  const before = day.lastWeek?.untilNow;
  const lost = [
    cancelled.count > 0 ? plural(cancelled.count, "cuenta cancelada", "cuentas canceladas") : null,
    today.refundsCount > 0 ? plural(today.refundsCount, "devolución", "devoluciones") : null,
  ].filter((part) => part !== null);

  const figures: Array<{ label: string; value: string; detail: string }> = [
    {
      label: "Ventas",
      value: formatCurrency(today.salesCents),
      detail: describeChange(today.salesCents, before?.salesCents, weekday, "Sin contar propinas"),
    },
    {
      label: "Cuentas cobradas",
      value: String(today.billsCount),
      detail: describeChange(today.billsCount, before?.billsCount, weekday, "Hoy"),
    },
    {
      label: "Promedio por cuenta",
      value: formatCurrency(today.averageCents),
      detail: describeChange(
        today.averageCents,
        before?.averageCents,
        weekday,
        "Sin contar propinas",
      ),
    },
    {
      label: "Cancelado y devuelto",
      value: formatCurrency(cancelled.totalCents + today.refundsCents),
      detail: lost.length > 0 ? lost.join(" y ") : "Nada por ahora",
    },
  ];

  return (
    <GlassPanel plane={1} radius="card" asChild>
      <dl className="grid grid-cols-2 xl:grid-cols-4">
        {figures.map((figure, index) => (
          <div
            key={figure.label}
            className={cn(
              "flex flex-col gap-1 border-[var(--border-subtle)] px-4 py-4 sm:px-5",
              index % 2 === 1 && "border-l",
              index >= 2 && "border-t xl:border-t-0",
              index === 2 && "xl:border-l",
            )}
          >
            <dt className="text-sm text-[var(--ink-muted)]">{figure.label}</dt>
            <dd className="text-xl font-semibold tracking-[-0.02em] tabular-nums text-[var(--ink-primary)] sm:text-2xl">
              {figure.value}
            </dd>
            <dd className="text-xs text-[var(--ink-muted)]">{figure.detail}</dd>
          </div>
        ))}
      </dl>
    </GlassPanel>
  );
}

/** Sales by hour next to what needs attention. */
export function DayDetail({
  day,
  weekday,
  aside,
}: {
  day: DayOverview;
  weekday: string;
  aside: ReactNode;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <GlassPanel plane={1} radius="card" className="p-4 sm:p-5">
          <SalesByHourChart
            todayByHour={day.todayByHour}
            lastWeekByHour={day.lastWeek?.byHour ?? null}
            lastWeekLabel={`${weekday} pasado`}
            currentHour={day.currentHour}
          />
        </GlassPanel>
        {aside}
    </div>
  );
}

const NUMBER_CELL = "px-3 py-3 text-right tabular-nums sm:px-5";

export function WaitersTable({ waiters }: { waiters: DayOverview["waiters"] }) {
  if (waiters.length === 0) return null;
  return (
    <GlassPanel plane={1} radius="card" className="overflow-hidden">
      <h2 className="px-4 pt-4 pb-2 text-base font-semibold text-[var(--ink-primary)] sm:px-5">
        Quién atendió hoy
      </h2>
      <table className="w-full text-sm">
        <thead className="text-xs text-[var(--ink-muted)]">
          <tr className="border-b border-[var(--border-subtle)]">
            <th scope="col" className="px-4 py-2 text-left font-medium sm:px-5">
              Nombre
            </th>
            <th scope="col" className={cn(NUMBER_CELL, "py-2 font-medium")}>
              Mesas abiertas
            </th>
            <th scope="col" className={cn(NUMBER_CELL, "hidden py-2 font-medium sm:table-cell")}>
              Cuentas
            </th>
            <th scope="col" className={cn(NUMBER_CELL, "py-2 font-medium")}>
              Ventas
            </th>
            <th scope="col" className={cn(NUMBER_CELL, "hidden py-2 font-medium sm:table-cell")}>
              Propinas
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--ink-primary)]">
          {waiters.map((waiter) => (
            <tr key={waiter.id}>
              <th scope="row" className="px-4 py-3 text-left font-medium sm:px-5">
                {waiter.name}
              </th>
              <td className={NUMBER_CELL}>{waiter.openTables}</td>
              <td className={cn(NUMBER_CELL, "hidden sm:table-cell")}>{waiter.billsCount}</td>
              <td className={NUMBER_CELL}>{formatCurrency(waiter.salesCents)}</td>
              <td className={cn(NUMBER_CELL, "hidden sm:table-cell")}>
                {formatCurrency(waiter.tipCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </GlassPanel>
  );
}
