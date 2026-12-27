"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@dolphin/ui";
import { formatCurrency } from "@dolphin/i18n";
import { buildHourRange, niceCeiling } from "./sales-chart-scale";

export interface SalesByHourChartProps {
  todayByHour: readonly number[];
  lastWeekByHour: readonly number[] | null;
  /** "martes pasado" */
  lastWeekLabel: string;
  currentHour: number;
}

const hourLabel = (hour: number) => `${hour}:00`;
const pesos = (cents: number) => formatCurrency(cents, { maximumFractionDigits: 0 });

function linePath(points: ReadonlyArray<{ x: number; y: number }>): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
}

/** Today's sales hour by hour over the same weekday of last week, when there is one. */
export function SalesByHourChart({
  todayByHour,
  lastWeekByHour,
  lastWeekLabel,
  currentHour,
}: SalesByHourChartProps) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [activeHour, setActiveHour] = useState<number | null>(null);

  const hours = buildHourRange(todayByHour, lastWeekByHour, currentHour);
  const firstHour = hours[0] ?? 0;
  const lastHour = hours[hours.length - 1] ?? firstHour;
  const span = Math.max(1, lastHour - firstHour);
  const top = niceCeiling(
    Math.max(...hours.flatMap((hour) => [todayByHour[hour] ?? 0, lastWeekByHour?.[hour] ?? 0])),
  );
  const x = (hour: number) => ((hour - firstHour) / span) * 100;
  const y = (cents: number) => 100 - (cents / top) * 100;
  const pointsOf = (values: readonly number[], until: number) =>
    hours
      .filter((hour) => hour <= until)
      .map((hour) => ({ x: x(hour), y: y(values[hour] ?? 0) }));

  const gridValues = [top, top / 2, 0];
  const labelStep = Math.max(1, Math.ceil(hours.length / 8));
  const active = activeHour === null ? null : Math.min(lastHour, Math.max(firstHour, activeHour));
  const todayAt = (hour: number) => (hour <= currentHour ? (todayByHour[hour] ?? 0) : null);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setActiveHour(firstHour + Math.round(((event.clientX - box.left) / box.width) * span));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setActiveHour((hour) =>
      Math.min(lastHour, Math.max(firstHour, (hour ?? Math.min(currentHour, lastHour)) + step)),
    );
  }

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-base font-semibold text-[var(--ink-primary)]">Ventas por hora</span>
        <span className="flex flex-wrap gap-x-4 text-sm text-[var(--ink-secondary)]">
          <LegendKey label="Hoy" />
          {lastWeekByHour ? <LegendKey label={`El ${lastWeekLabel}`} dashed /> : null}
        </span>
      </figcaption>

      <div className="flex gap-3">
        <div aria-hidden="true" className="relative w-14 shrink-0 text-xs text-[var(--ink-muted)]">
          {gridValues.map((value) => (
            <span
              key={value}
              className="absolute right-0 -translate-y-1/2 tabular-nums"
              style={{ top: `${y(value)}%` }}
            >
              {pesos(value)}
            </span>
          ))}
        </div>
        <div
          ref={plotRef}
          role="group"
          tabIndex={0}
          aria-label="Gráfica de ventas por hora. Usa las flechas para recorrer las horas."
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          onPointerLeave={() => setActiveHour(null)}
          onBlur={() => setActiveHour(null)}
          onKeyDown={handleKeyDown}
          className="spatial-focus-ring relative h-48 min-w-0 flex-1 touch-pan-y sm:h-56"
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            {gridValues.map((value) => (
              <line
                key={value}
                x1="0"
                x2="100"
                y1={y(value)}
                y2={y(value)}
                stroke="var(--border-subtle)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {active === null ? null : (
              <line
                x1={x(active)}
                x2={x(active)}
                y1="0"
                y2="100"
                stroke="var(--border-control)"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {lastWeekByHour ? (
              <path
                d={linePath(pointsOf(lastWeekByHour, lastHour))}
                fill="none"
                stroke="var(--ink-muted)"
                strokeWidth="1.5"
                strokeDasharray="5 5"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
            <path
              d={linePath(pointsOf(todayByHour, currentHour))}
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <Dot
            left={x(Math.min(currentHour, lastHour))}
            top={y(todayByHour[Math.min(currentHour, lastHour)] ?? 0)}
          />
          {active === null ? null : (
            <>
              {todayAt(active) === null ? null : <Dot left={x(active)} top={y(todayAt(active) ?? 0)} />}
              <div
                role="status"
                className={cn(
                  "pointer-events-none absolute top-0 z-10 flex w-max flex-col gap-1 rounded-[var(--radius-control)] bg-[var(--glass-plane-3)] px-3 py-2 text-xs text-[var(--ink-secondary)] shadow-[var(--elevation-2)] ring-1 ring-[var(--border-subtle)]",
                  x(active) > 50 ? "-translate-x-[calc(100%+0.75rem)]" : "translate-x-3",
                )}
                style={{ left: `${x(active)}%` }}
              >
                <span>
                  {hourLabel(active)} a {hourLabel(active + 1)}
                  {active === currentHour ? ", va corriendo" : ""}
                </span>
                {todayAt(active) === null ? null : (
                  <TooltipRow label="Hoy" cents={todayAt(active) ?? 0} />
                )}
                {lastWeekByHour ? (
                  <TooltipRow
                    label={`El ${lastWeekLabel}`}
                    cents={lastWeekByHour[active] ?? 0}
                    dashed
                  />
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
      <div aria-hidden="true" className="relative ml-17 h-5 text-xs text-[var(--ink-muted)]">
        {hours.map((hour, index) =>
          index % labelStep === 0 ? (
            <span
              key={hour}
              className={cn("absolute tabular-nums", index > 0 && "-translate-x-1/2")}
              style={{ left: `${x(hour)}%` }}
            >
              {hourLabel(hour)}
            </span>
          ) : null,
        )}
      </div>

      <table className="sr-only">
        <caption>Ventas por hora</caption>
        <thead>
          <tr>
            <th scope="col">Hora</th>
            <th scope="col">Hoy</th>
            {lastWeekByHour ? <th scope="col">El {lastWeekLabel}</th> : null}
          </tr>
        </thead>
        <tbody>
          {hours.map((hour) => {
            const cents = todayAt(hour);
            return (
              <tr key={hour}>
                <th scope="row">{hourLabel(hour)}</th>
                <td>{cents === null ? "Todavía no" : formatCurrency(cents)}</td>
                {lastWeekByHour ? <td>{formatCurrency(lastWeekByHour[hour] ?? 0)}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}

function LineKey({ dashed = false }: { dashed?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "w-5 shrink-0 border-t-2",
        dashed ? "border-dashed border-[var(--ink-muted)]" : "border-[var(--accent-primary)]",
      )}
    />
  );
}

function LegendKey({ label, dashed }: { label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LineKey dashed={dashed} />
      {label}
    </span>
  );
}

function TooltipRow({ label, cents, dashed }: { label: string; cents: number; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <LineKey dashed={dashed} />
      <strong className="text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
        {formatCurrency(cents)}
      </strong>
      {label}
    </span>
  );
}

function Dot({ left, top }: { left: number; top: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent-primary)] ring-2 ring-[var(--glass-plane-2)]"
      style={{ left: `${left}%`, top: `${top}%` }}
    />
  );
}
