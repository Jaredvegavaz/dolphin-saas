"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleCheck, FileChartColumn } from "lucide-react";
import { Button, GlassPanel, Switch, toast } from "@dolphin/ui";
import { toggleBranchOpenAction } from "@/actions/branch";
import { getVisibleAppNavItems, type AppNavIconKey } from "@/components/shell/nav-items";
import type { MemberRole } from "@dolphin/db";
import type { BranchNowSummary } from "@/lib/branch-now";
import type { BranchSales } from "@/lib/branch-sales-periods";
import type { DayOverview } from "@/lib/day-overview";
import type { FirstStep } from "@/lib/first-steps";
import type { LocationSummary } from "@/lib/session";
import { BranchSalesCard } from "./BranchSalesCard";
import { DayDetail, DayFigures, WaitersTable } from "./DayOverviewPanel";
import { FirstStepsCard } from "./FirstStepsCard";

export interface BranchOverviewClientProps {
  location: LocationSummary;
  memberRole: MemberRole;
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
      label: "Turno de caja",
      value: now.shift
        ? `Abierto desde ${new Intl.DateTimeFormat("es-MX", {
            timeStyle: "short",
            timeZone: timezone,
          }).format(new Date(now.shift.openedAtIso))}`
        : "Cerrado",
    },
  ];
}

export function BranchOverviewClient({
  location,
  memberRole,
  now,
  day,
  branchSales,
  firstSteps,
  canToggleBranch,
  todayIso,
}: BranchOverviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const visibleItems = new Map(
    getVisibleAppNavItems(memberRole).map((item) => [item.id, item]),
  );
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
      toast.success(
        nextOpen
          ? `${location.name} marcada como abierta`
          : `${location.name} marcada como cerrada`,
      );
      router.refresh();
    });
  }

  const toReview = <ToReview now={now} visibleItems={visibleItems} />;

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
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex min-h-11 items-center gap-3 text-sm font-medium text-[var(--ink-primary)]">
            {location.isOpen ? "Sucursal abierta" : "Sucursal cerrada"}
            <Switch
              checked={location.isOpen}
              disabled={!canToggleBranch || isPending}
              onCheckedChange={handleToggleBranch}
              aria-label="Cambiar estado abierta o cerrada de la sucursal"
            />
          </span>
          {memberRole === "owner" || memberRole === "admin" ? (
            <Button asChild variant="glass" size="sm">
              <Link href="/app/finanzas">
                <FileChartColumn className="h-4 w-4" aria-hidden="true" />
                Ver finanzas
              </Link>
            </Button>
          ) : null}
        </div>
      </header>

      {firstSteps ? <FirstStepsCard steps={firstSteps} /> : null}
      {day && !firstSteps ? <DayFigures day={day} weekday={weekday} /> : null}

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

      {day && !firstSteps ? <DayDetail day={day} weekday={weekday} aside={toReview} /> : toReview}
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
}: {
  now: BranchNowSummary;
  visibleItems: ReadonlyMap<AppNavIconKey, unknown>;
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
        count: now.attendanceToValidate,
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
            Todo al día en esta sucursal.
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
