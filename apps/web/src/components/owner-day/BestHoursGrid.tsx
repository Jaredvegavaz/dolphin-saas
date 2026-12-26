"use client";

import { useState } from "react";
import { cn } from "@dolphin/ui";
import type { BusyHour } from "@/lib/owner-day";
import { WEEKDAYS, formatHour, formatHourRange, formatPesos } from "./format";

const SHORT_WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
/** How much of the accent color each step carries, from the calmest hour to the busiest. */
const STEPS = [18, 38, 58, 78, 100];

function describe(cell: BusyHour): string {
  return `${WEEKDAYS[cell.weekday]!} de ${formatHourRange(cell.hour)}: ${formatPesos(cell.averageCents)}`;
}

const shade = (step: number) =>
  `color-mix(in srgb, var(--accent-secondary) ${STEPS[step]}%, transparent)`;

/** Average sales per weekday and hour. `busyHours` comes sorted, the best first. */
export function BestHoursGrid({ busyHours }: { busyHours: readonly BusyHour[] }) {
  const [active, setActive] = useState<BusyHour | null>(null);
  const hours = busyHours.map((cell) => cell.hour);
  const first = Math.min(...hours);
  const rows = Array.from({ length: Math.max(...hours) - first + 1 }, (_, i) => first + i);
  const top = busyHours[0]!.averageCents;
  const cells = new Map(busyHours.map((cell) => [`${cell.weekday}|${cell.hour}`, cell]));

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:gap-8">
      <div className="flex flex-col gap-2 lg:w-72 lg:shrink-0">
        <h3 className="text-sm font-medium text-[var(--ink-secondary)]">Las que más venden</h3>
        <ol className="flex flex-col gap-2">
          {busyHours.slice(0, 3).map((cell) => (
            <li
              key={`${cell.weekday}|${cell.hour}`}
              className="flex items-baseline justify-between gap-3 text-base text-[var(--ink-primary)]"
            >
              <span className="first-letter:uppercase">
                {WEEKDAYS[cell.weekday]}, {formatHourRange(cell.hour)}
              </span>
              <strong className="tabular-nums">{formatPesos(cell.averageCents)}</strong>
            </li>
          ))}
        </ol>
        <p className="min-h-10 text-sm text-[var(--ink-secondary)] first-letter:uppercase" aria-live="polite">
          {active ? describe(active) : "Toca un cuadro para ver cuánto se vende a esa hora."}
        </p>
        <div className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
          Menos
          {STEPS.map((step, index) => (
            <span
              key={step}
              className="h-3.5 w-3.5 rounded-[3px]"
              style={{ backgroundColor: shade(index) }}
              aria-hidden="true"
            />
          ))}
          Más venta
        </div>
      </div>

      <table className="w-full table-fixed border-separate border-spacing-0.5 text-xs text-[var(--ink-secondary)]">
        <thead>
          <tr>
            <th className="w-14" scope="col">
              <span className="sr-only">Hora</span>
            </th>
            {SHORT_WEEKDAYS.map((name) => (
              <th key={name} scope="col" className="pb-1 text-center font-medium">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody onMouseLeave={() => setActive(null)}>
          {rows.map((hour) => (
            <tr key={hour}>
              <th scope="row" className="whitespace-nowrap pr-2 text-right font-normal tabular-nums">
                {formatHour(hour)}
              </th>
              {SHORT_WEEKDAYS.map((name, weekday) => {
                const cell = cells.get(`${weekday}|${hour}`);
                if (!cell) {
                  return (
                    <td key={name} className="p-0">
                      <span className="block h-7 rounded-[4px] bg-[var(--surface-subtle)]">
                        <span className="sr-only">Sin ventas</span>
                      </span>
                    </td>
                  );
                }
                const step = Math.min(
                  STEPS.length - 1,
                  Math.floor((cell.averageCents / top) * STEPS.length),
                );
                return (
                  <td key={name} className="p-0">
                    <button
                      type="button"
                      aria-label={describe(cell)}
                      onMouseEnter={() => setActive(cell)}
                      onFocus={() => setActive(cell)}
                      onClick={() => setActive(cell)}
                      className={cn(
                        "spatial-focus-ring block h-7 w-full rounded-[4px]",
                        active === cell && "outline-2 outline-[var(--ink-primary)]",
                      )}
                      style={{ backgroundColor: shade(step) }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
