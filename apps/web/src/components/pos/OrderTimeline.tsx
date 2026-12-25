import { formatTime } from "@dolphin/i18n";
import { cn } from "@dolphin/ui";
import type { OrderTimelineStep, OrderTimelineTone } from "@/lib/order-timeline";

const DOT_BY_TONE: Record<OrderTimelineTone, string> = {
  neutral: "bg-[var(--ink-muted)]",
  good: "bg-[var(--status-available)]",
  warning: "bg-[var(--status-warning)]",
};

export function OrderTimeline({
  steps,
  timezone,
}: {
  steps: readonly OrderTimelineStep[];
  timezone: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Historia de la cuenta</h3>
      <ol className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-3">
        {steps.map((step, index) => (
          <li key={`${step.atIso}-${index}`} className="flex gap-3 text-sm">
            <time
              dateTime={step.atIso}
              className="w-[4.75rem] shrink-0 whitespace-nowrap tabular-nums text-xs leading-5 text-[var(--ink-secondary)]"
            >
              {formatTime(step.atIso, { timeZone: timezone })}
            </time>
            <span
              aria-hidden="true"
              className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-[var(--radius-pill)]", DOT_BY_TONE[step.tone])}
            />
            <span className="flex min-w-0 flex-col">
              <span className="font-medium text-[var(--ink-primary)]">{step.title}</span>
              {step.detail ? (
                <span className="text-xs text-[var(--ink-secondary)]">{step.detail}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
