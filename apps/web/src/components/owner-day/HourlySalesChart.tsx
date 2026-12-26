"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@dolphin/ui";
import type { HourPoint } from "@/lib/owner-day";
import { formatHour, formatHourRange, formatPesos } from "./format";

/** The next clean amount above the highest bar, in cents. */
export function getAxisTop(highestCents: number): number {
  const pesos = Math.max(highestCents / 100, 100);
  const power = 10 ** Math.floor(Math.log10(pesos));
  const step = [1, 2, 4, 5, 10].find((candidate) => candidate * power >= pesos) ?? 10;
  return step * power * 100;
}

export function HourlySalesChart({
  hours,
  dayLabel,
  lastWeekLabel,
}: {
  hours: readonly HourPoint[];
  dayLabel: string;
  lastWeekLabel: string;
}) {
  const [activeHour, setActiveHour] = useState<number | null>(null);
  const best = hours.reduce((top, point) => (point.salesCents > top.salesCents ? point : top));
  const active = hours.find((point) => point.hour === activeHour) ?? null;
  const top = getAxisTop(Math.max(...hours.flatMap((p) => [p.salesCents, p.lastWeekCents])));
  const heightOf = (cents: number) => `${Math.max(0, cents / top) * 100}%`;

  return (
    <div className="flex flex-col gap-3">
      <p className="min-h-6 text-base text-[var(--ink-primary)]" aria-live="polite">
        {active ? (
          <>
            {formatHourRange(active.hour)}: <strong>{formatPesos(active.salesCents)}</strong>
            <span className="text-[var(--ink-secondary)]">
              {" "}
              · {lastWeekLabel}: {formatPesos(active.lastWeekCents)}
            </span>
          </>
        ) : best.salesCents > 0 ? (
          <>
            La mejor hora: {formatHourRange(best.hour)}, con{" "}
            <strong>{formatPesos(best.salesCents)}</strong>
          </>
        ) : (
          "Todavía no hay ventas cobradas este día."
        )}
      </p>

      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--ink-secondary)]">
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] bg-[var(--accent-secondary)]" aria-hidden="true" />
          {dayLabel}
        </li>
        <li className="flex items-center gap-2">
          <span className="h-0.5 w-4 bg-[var(--ink-primary)]" aria-hidden="true" />
          {lastWeekLabel}
        </li>
      </ul>

      <div className="flex gap-2">
        <div
          className="flex h-52 w-14 shrink-0 flex-col justify-between text-right text-xs tabular-nums text-[var(--ink-secondary)]"
          aria-hidden="true"
        >
          {[top, top / 2, 0].map((tick) => (
            <span key={tick} className="-my-2 leading-4">
              {formatPesos(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-52" onMouseLeave={() => setActiveHour(null)}>
            {[0, 50, 100].map((position) => (
              <span
                key={position}
                aria-hidden="true"
                className="absolute inset-x-0 h-px bg-[var(--border-subtle)]"
                style={{ bottom: `${position}%` }}
              />
            ))}
            <div className="absolute inset-0 flex">
              {hours.map((point) => (
                <button
                  key={point.hour}
                  type="button"
                  onMouseEnter={() => setActiveHour(point.hour)}
                  onFocus={() => setActiveHour(point.hour)}
                  onClick={() => setActiveHour(point.hour)}
                  onBlur={() => setActiveHour(null)}
                  aria-label={`${formatHourRange(point.hour)}: ${formatPesos(point.salesCents)}. ${lastWeekLabel}: ${formatPesos(point.lastWeekCents)}`}
                  className={cn(
                    "spatial-focus-ring relative h-full min-w-0 flex-1 rounded-t-[4px]",
                    activeHour === point.hour && "bg-[var(--surface-subtle)]",
                  )}
                >
                  <span
                    className="absolute bottom-0 left-1/2 w-3/5 max-w-6 -translate-x-1/2 rounded-t-[4px] bg-[var(--accent-secondary)]"
                    style={{ height: heightOf(point.salesCents) }}
                  />
                  {point.lastWeekCents > 0 ? (
                    <span
                      className="absolute left-1/2 h-0.5 w-4/5 max-w-8 -translate-x-1/2 bg-[var(--ink-primary)]"
                      style={{ bottom: heightOf(point.lastWeekCents) }}
                    />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 flex text-xs text-[var(--ink-secondary)]" aria-hidden="true">
            {hours.map((point, index) => (
              <span key={point.hour} className="relative h-4 min-w-0 flex-1">
                {index % Math.ceil(hours.length / 5) === 0 ? (
                  <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                    {formatHour(point.hour)}
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="group text-sm text-[var(--ink-primary)]">
        <summary className="spatial-focus-ring flex min-h-11 cursor-pointer items-center gap-1.5 font-medium">
          Ver hora por hora
          <ChevronDown
            className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </summary>
        <table className="w-full max-w-lg text-left tabular-nums">
          <thead className="text-[var(--ink-secondary)]">
            <tr>
              <th className="py-1.5 font-medium">Hora</th>
              <th className="py-1.5 text-right font-medium">{dayLabel}</th>
              <th className="py-1.5 text-right font-medium">{lastWeekLabel}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {hours.map((point) => (
              <tr key={point.hour}>
                <td className="py-1.5">{formatHourRange(point.hour)}</td>
                <td className="py-1.5 text-right">{formatPesos(point.salesCents)}</td>
                <td className="py-1.5 text-right">{formatPesos(point.lastWeekCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
