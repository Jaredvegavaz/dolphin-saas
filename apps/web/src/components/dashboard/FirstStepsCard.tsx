import Link from "next/link";
import { ChevronRight, Circle, CircleCheck } from "lucide-react";
import { cn, GlassPanel } from "@dolphin/ui";
import type { FirstStep } from "@/lib/first-steps";

export function FirstStepsCard({ steps }: { steps: FirstStep[] }) {
  const doneCount = steps.filter((step) => step.done).length;
  return (
    <section aria-labelledby="first-steps-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2
          id="first-steps-heading"
          className="text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]"
        >
          Primeros pasos
        </h2>
        <span className="tabular-nums text-sm text-[var(--ink-secondary)]">
          {doneCount} de {steps.length}
        </span>
      </div>
      <GlassPanel plane={1} radius="card" className="overflow-hidden">
        <ol className="divide-y divide-[var(--border-subtle)]">
          {steps.map((step) => {
            const Icon = step.done ? CircleCheck : Circle;
            return (
              <li key={step.id}>
                <Link
                  href={step.href}
                  className="spatial-focus-ring flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-[var(--surface-subtle)]"
                >
                  <Icon
                    className={cn(
                      "h-5 w-5 shrink-0",
                      step.done ? "text-[var(--status-available)]" : "text-[var(--ink-muted)]",
                    )}
                    aria-hidden="true"
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">
                      {step.title}
                      {step.done ? <span className="sr-only"> (listo)</span> : null}
                    </span>
                    {step.done ? null : (
                      <span className="text-xs text-[var(--ink-secondary)]">
                        {step.description}
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ol>
      </GlassPanel>
    </section>
  );
}
