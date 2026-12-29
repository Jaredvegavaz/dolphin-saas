"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleCheck } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import { Button, GlassPanel, Switch, toast } from "@dolphin/ui";
import { toggleBranchOpenAction } from "@/actions/branch";
import {
  getVisibleAppNavItems,
  type AppNavIconKey,
  type NavAccess,
} from "@/components/shell/nav-items";
import type { BranchNowSummary } from "@/lib/branch-now";
import type { BranchSales } from "@/lib/branch-sales-periods";
import type { DayOverview } from "@/lib/day-overview";
import type { FirstStep } from "@/lib/first-steps";
import type { LocationSummary } from "@/lib/session";
import { BranchSalesCard } from "./BranchSalesCard";
import { DayDetail, DayFigures, MoneyEventsList, WaitersTable } from "./DayOverviewPanel";
import { FirstStepsCard } from "./FirstStepsCard";

export interface BranchOverviewClientProps {
  location: LocationSummary;
  access: NavAccess;
  now: BranchNowSummary;
  /** Null for people who may not see the money of the day. */
  day: DayOverview | null;
  /** One row per branch; empty with a single branch. */
  branchSales: BranchSales[];
  firstSteps: FirstStep[] | null;
  canToggleBranch: boolean;
  todayIso: string;
}

interface NowFigure {
  navId: AppNavIconKey;
  label: string;
  value: string;
}

/** The hour for a shift of today; the day too for one that nobody closed. */
function describeOpening(openedAtIso: string, timezone: string): string {
  const openedAt = new Date(openedAtIso);
  const isToday =
    formatDateInTimezone(openedAt, timezone, { dateStyle: "short" }) ===
    formatDateInTimezone(new Date(), timezone, { dateStyle: "short" });
  return isToday
    ? `las ${formatDateInTimezone(openedAt, timezone, { timeStyle: "short" })}`
    : `el ${formatDateInTimezone(openedAt, timezone, { weekday: "short", day: "numeric" })}`;
}

function buildNowFigures(now: BranchNowSummary, timezone: string): NowFigure[] {
  return [
    { navId: "orders", label: "Cuentas abiertas", value: String(now.openOrders) },
    {
      navId: "tables",
      label: "Mesas ocupadas",
      value: `${now.occupiedTables} de ${now.totalTables}`,
    },
    { navId: "kds", label: "Pedidos en cocina", value: String(now.kitchenOrders) },
    {
      navId: "cash",
      label: "Caja",
      value: now.shift
        ? `Abierta desde ${describeOpening(now.shift.openedAtIso, timezone)}`
        : "Cerrada",
    },
  ];
}

export function BranchOverviewClient({
  location,
  access,
  now,
  day,
  branchSales,
  firstSteps,
  canToggleBranch,
  todayIso,
}: BranchOverviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const visibleItems = new Map(getVisibleAppNavItems(access).map((item) => [item.id, item]));
  const today = new Date(todayIso);
  const formatToday = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("es-MX", { ...options, timeZone: location.timezone }).format(today);
  const weekday = formatToday({ weekday: "long" });

  function handleToggleBranch(nextOpen: boolean) {
    startTransition(async () => {
      const result = await toggleBranchOpenAction({
        locationId: location.id,
        isOpen: nextOpen,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(nextOpen ? "Ya recibes pedidos en línea" : "Pausaste los pedidos en línea");
      router.refresh();
    });
  }

  const showsSchedules = !access.hiddenFeatures.includes("schedules");
  const toReview = (
    <ToReview now={now} visibleItems={visibleItems} showsSchedules={showsSchedules} />
  );

  // Until the first sale every figure is a zero, so the screen is only the way to get there.
  if (firstSteps) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          Vamos a tu primera venta
        </h1>
        <FirstStepsCard steps={firstSteps} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-1">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            Resumen de hoy
          </h1>
          <p className="text-sm text-[var(--ink-muted)] first-letter:uppercase">
            {formatToday({ weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {visibleItems.has("ownerDay") ? (
            <Button asChild variant="glass" size="sm">
              <Link href="/app/mi-dia">Ganancia y mejores horas</Link>
            </Button>
          ) : null}
          {/* Being open or closed only changes whether the online store takes orders. */}
          {access.hiddenFeatures.includes("online") ? null : (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-[var(--ink-primary)]">
              Recibir pedidos en línea
              <Switch
                checked={location.isOpen}
                disabled={!canToggleBranch || isPending}
                onCheckedChange={handleToggleBranch}
                aria-label="Recibir pedidos en línea"
              />
            </label>
          )}
        </div>
      </header>

      {day ? <DayFigures day={day} weekday={weekday} /> : null}

      <GlassPanel asChild plane={1} radius="card">
        <section aria-labelledby="now-heading" className="flex flex-col">
          <h2
            id="now-heading"
            className="px-4 pt-4 text-base font-semibold text-[var(--ink-primary)] sm:px-5"
          >
            Ahora mismo
          </h2>
          <ul className="grid grid-cols-2 gap-1 p-2 lg:grid-cols-4">
            {buildNowFigures(now, location.timezone).map((figure) => {
              const item = visibleItems.get(figure.navId);
              if (!item) return null;
              return (
                <li key={figure.navId}>
                  <Link
                    href={item.href}
                    className="spatial-focus-ring spatial-hover-surface flex h-full flex-col gap-0.5 rounded-[var(--radius-control)] px-2 py-2 sm:px-3"
                  >
                    <span className="text-sm text-[var(--ink-muted)]">{figure.label}</span>
                    <span className="text-base font-semibold tabular-nums text-[var(--ink-primary)]">
                      {figure.value}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </GlassPanel>

      {day ? <DayDetail day={day} weekday={weekday} aside={toReview} /> : toReview}
      {day ? <MoneyEventsList events={day.money.events} timezone={location.timezone} /> : null}
      {branchSales.length > 1 ? (
        <BranchSalesCard branches={branchSales} activeId={location.id} />
      ) : null}
      {day ? <WaitersTable waiters={day.waiters} /> : null}
    </div>
  );
}

function ToReview({
  now,
  visibleItems,
  showsSchedules,
}: {
  now: BranchNowSummary;
  visibleItems: ReadonlyMap<AppNavIconKey, unknown>;
  showsSchedules: boolean;
}) {
  const tasks = (
    [
      {
        navId: "printers",
        href: "/app/impresoras",
        count: now.unprintedTickets,
        one: "ticket sin imprimir",
        many: "tickets sin imprimir",
      },
      {
        navId: "inventory",
        href: "/app/inventario",
        count: now.lowStockItems,
        one: "insumo por acabarse",
        many: "insumos por acabarse",
      },
      {
        navId: "staff",
        href: "/app/asistencia",
        count: showsSchedules ? now.attendanceToValidate : 0,
        one: "asistencia por validar",
        many: "asistencias por validar",
      },
    ] as const
  ).filter((task) => task.count > 0 && visibleItems.has(task.navId));

  return (
    <GlassPanel asChild plane={1} radius="card">
      <section aria-labelledby="review-heading" className="flex flex-col overflow-hidden">
        <h2
          id="review-heading"
          className="px-4 pt-4 pb-2 text-base font-semibold text-[var(--ink-primary)] sm:px-5"
        >
          Por revisar
        </h2>
        {tasks.length === 0 ? (
          <p className="flex items-center gap-2 px-4 pt-1 pb-5 text-sm text-[var(--ink-secondary)] sm:px-5">
            <CircleCheck
              className="h-5 w-5 shrink-0 text-[var(--status-available)]"
              aria-hidden="true"
            />
            Todo al día.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {tasks.map((task) => (
              <li key={task.href}>
                <Link
                  href={task.href}
                  className="spatial-focus-ring spatial-hover-surface flex min-h-14 items-center gap-3 px-4 py-2 text-sm font-medium text-[var(--ink-primary)] sm:px-5"
                >
                  <span className="flex-1">
                    {task.count} {task.count === 1 ? task.one : task.many}
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </GlassPanel>
  );
}
