"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Button, GlassPanel, Input, PillBar, cn } from "@dolphin/ui";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { shiftIsoDate, type OwnerDayReport } from "@/lib/owner-day";
import { useActionTransition } from "@/lib/use-action-transition";
import { BestHoursGrid } from "./BestHoursGrid";
import { BranchComparison } from "./BranchComparison";
import { ChangeText } from "./ChangeText";
import { HourlySalesChart } from "./HourlySalesChart";
import { formatDay, formatPesos } from "./format";

const ALL_BRANCHES = "todas";
/** Fewer days than this say more about luck than about the best hours. */
const MIN_BUSY_DAYS = 7;

export interface OwnerDayClientProps {
  report: OwnerDayReport;
  day: string;
  today: string;
  branches: { id: string; name: string }[];
  selectedBranchId: string | null;
  /** Hour of the data, already in the branch's time. */
  updatedAt: string;
}

export function OwnerDayClient({
  report,
  day,
  today,
  branches,
  selectedBranchId,
  updatedAt,
}: OwnerDayClientProps) {
  const router = useRouter();
  const [isLoading, startLoading] = useActionTransition();
  const { totals, lastWeek } = report;
  const isToday = day === today;
  const lastWeekLabel = formatDay(shiftIsoDate(day, -7));

  function open(next: { day?: string; branchId?: string }) {
    const nextDay = next.day ?? day;
    const branchId = next.branchId ?? selectedBranchId ?? ALL_BRANCHES;
    const params = new URLSearchParams();
    if (nextDay !== today) params.set("fecha", nextDay);
    if (branchId !== ALL_BRANCHES) params.set("sucursal", branchId);
    startLoading(() => router.push(`/app/mi-dia${params.size > 0 ? `?${params}` : ""}`));
  }

  const figures = [
    { label: "Cuentas cobradas", value: String(totals.orders) },
    { label: "Promedio por cuenta", value: formatPesos(totals.averageTicketCents) },
    {
      label: "Ganancia",
      value: formatPesos(totals.profitCents),
      detail: "Ya sin impuestos ni costo de los platillos. Falta restar renta y sueldos.",
    },
    { label: "Propinas", value: formatPesos(totals.tipsCents), detail: "No se suman a la venta" },
  ];

  return (
    <div
      aria-busy={isLoading}
      className={cn("flex flex-col gap-5 transition-opacity", isLoading && "opacity-60")}
    >
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-5 p-4 sm:p-6">
        <ScreenHeader
          title="Mi día"
          onBack={{ label: "Volver al resumen", onSelect: () => router.push("/app") }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="glass"
            aria-label="Día anterior"
            onClick={() => open({ day: shiftIsoDate(day, -1) })}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Button>
          <Input
            type="date"
            aria-label="Día"
            key={day}
            max={today}
            defaultValue={day}
            onChange={(event) => {
              if (event.target.value && event.target.value <= today) {
                open({ day: event.target.value });
              }
            }}
            className="w-40 tabular-nums"
          />
          <Button
            type="button"
            size="icon"
            variant="glass"
            aria-label="Día siguiente"
            disabled={isToday}
            onClick={() => open({ day: shiftIsoDate(day, 1) })}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Button>
          {isToday ? null : (
            <Button type="button" variant="ghost" onClick={() => open({ day: today })}>
              Volver a hoy
            </Button>
          )}
          {branches.length > 1 ? (
            <PillBar
              items={[{ id: ALL_BRANCHES, label: "Todas" }, ...branches.map(toPill)]}
              value={selectedBranchId ?? ALL_BRANCHES}
              onValueChange={(branchId) => open({ branchId })}
              ariaLabel="Sucursal"
            />
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-[var(--ink-secondary)]">
            {isToday ? "Venta de hoy" : `Venta del ${formatDay(day)}`}
          </p>
          <p className="text-5xl font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
            {formatPesos(totals.salesCents)}
          </p>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-base text-[var(--ink-secondary)]">
            <ChangeText changePct={lastWeek.changePct} />
            <span>
              {lastWeek.changePct === null
                ? `el ${lastWeekLabel}${isToday ? " a esta hora" : ""}.`
                : `que el ${lastWeekLabel}${isToday ? " a esta hora" : ""} (${formatPesos(lastWeek.salesCents)}).`}
              {isToday && report.lastWeekFullDayCents > 0
                ? ` Ese día cerró en ${formatPesos(report.lastWeekFullDayCents)}.`
                : ""}
            </span>
          </div>
          {totals.refundsCents > 0 ? (
            <p className="text-sm text-[var(--ink-secondary)]">
              Se cobraron {formatPesos(totals.salesCents + totals.refundsCents)} y ya se restaron{" "}
              {formatPesos(totals.refundsCents)} de devoluciones.
            </p>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {figures.map((figure) => (
            <GlassPanel
              key={figure.label}
              plane={1}
              radius="card"
              className="flex flex-col gap-1 p-4"
            >
              <dt className="text-sm text-[var(--ink-secondary)]">{figure.label}</dt>
              <dd className="text-xl font-semibold text-[var(--ink-primary)]">{figure.value}</dd>
              {figure.detail ? (
                <dd className="text-xs text-[var(--ink-secondary)]">{figure.detail}</dd>
              ) : null}
            </GlassPanel>
          ))}
        </dl>

        {report.dishesWithoutCost.length > 0 ? (
          <p
            role="status"
            className="rounded-[var(--radius-control)] border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]"
          >
            La ganancia real es menor: {describeMissingCosts(report.dishesWithoutCost)}.{" "}
            <Link href="/app/menu" className="spatial-focus-ring font-semibold underline">
              Poner costos en Menú
            </Link>
          </p>
        ) : null}

        {isToday ? (
          <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--ink-secondary)]">
            Datos de las {updatedAt}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              loading={isLoading}
              onClick={() => startLoading(() => router.refresh())}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Actualizar</span>
            </Button>
          </div>
        ) : null}
      </GlassPanel>

      {branches.length > 1 && selectedBranchId === null ? (
        <Section title="Tus sucursales">
          <GlassPanel plane={1} radius="card" className="overflow-hidden">
            <BranchComparison
              branches={report.branches}
              onSelect={(branchId) => open({ branchId })}
            />
          </GlassPanel>
        </Section>
      ) : null}

      <Section title="Venta por hora">
        <GlassPanel plane={1} radius="card" className="p-4 sm:p-5">
          {report.hours.length > 0 ? (
            <HourlySalesChart
              hours={report.hours}
              dayLabel={isToday ? "Hoy" : formatDay(day)}
              lastWeekLabel={lastWeekLabel}
            />
          ) : (
            <p className="text-base text-[var(--ink-secondary)]">
              No hay ventas cobradas este día ni el {lastWeekLabel}.
            </p>
          )}
        </GlassPanel>
      </Section>

      <Section title="Tus mejores horas">
        <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4 sm:p-5">
          {report.busyDays >= MIN_BUSY_DAYS && report.busyHours.length > 0 ? (
            <>
              <p className="text-sm text-[var(--ink-secondary)]">
                Venta promedio de las 4 semanas anteriores, con {report.busyDays} días de venta.
              </p>
              <BestHoursGrid busyHours={report.busyHours} />
            </>
          ) : (
            <p className="text-base text-[var(--ink-secondary)]">
              Aquí verás qué días y a qué horas vendes más. Hacen falta al menos {MIN_BUSY_DAYS}{" "}
              días de venta; llevas {report.busyDays}.
            </p>
          )}
        </GlassPanel>
      </Section>
    </div>
  );
}

const toPill = ({ id, name }: { id: string; name: string }) => ({ id, label: name });

function describeMissingCosts(dishes: readonly string[]): string {
  const shown = dishes.slice(0, 3).join(", ");
  const rest = dishes.length - 3;
  const names = rest > 0 ? `${shown} y ${rest} más` : shown;
  return `${dishes.length === 1 ? "falta el costo de" : "faltan los costos de"} ${names}`;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="px-1 text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
        {title}
      </h2>
      {children}
    </section>
  );
}
