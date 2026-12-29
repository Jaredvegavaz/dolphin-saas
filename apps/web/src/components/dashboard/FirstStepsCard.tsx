import Link from "next/link";
import { ChevronRight, Circle, CircleCheck } from "lucide-react";
import { Button, cn, GlassPanel } from "@dolphin/ui";
import type { FirstStep } from "@/lib/first-steps";

/** What is left before selling. Only the next step has a button; the others can still be opened. */
export function FirstStepsCard({ steps }: { steps: FirstStep[] }) {
  const doneCount = steps.filter((step) => step.done).length;
  const nextStep = steps.find((step) => !step.done);
  return (
    <GlassPanel asChild plane={1} radius="card">
      <section aria-labelledby="first-steps-heading" className="flex flex-col overflow-hidden">
        <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-2 sm:px-5">
          <h2
            id="first-steps-heading"
            className="text-base font-semibold text-[var(--ink-primary)]"
          >
            Primeros pasos
          </h2>
          <span className="text-sm tabular-nums text-[var(--ink-secondary)]">
            {doneCount} de {steps.length}
          </span>
        </div>
        <ol className="divide-y divide-[var(--border-subtle)]">
          {steps.map((step) =>
            step === nextStep ? (
              <li
                key={step.id}
                className="flex flex-wrap items-center gap-3 bg-[var(--accent-primary-soft)] px-4 py-4 sm:px-5"
              >
                <Circle
                  className="h-5 w-5 shrink-0 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <div className="flex min-w-48 flex-1 flex-col">
                  <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[var(--ink-secondary)]">{step.description}</p>
                </div>
                <Button asChild variant="primary">
                  <Link href={step.href}>{step.action}</Link>
                </Button>
              </li>
            ) : (
              <li key={step.id}>
                <Link
                  href={step.href}
                  className="spatial-focus-ring spatial-hover-surface flex min-h-14 items-center gap-3 px-4 py-2 sm:px-5"
                >
                  {step.done ? (
                    <CircleCheck
                      className="h-5 w-5 shrink-0 text-[var(--status-available)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-5 w-5 shrink-0 text-[var(--ink-muted)]"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={cn(
                      "flex-1 text-sm font-medium",
                      step.done ? "text-[var(--ink-muted)]" : "text-[var(--ink-primary)]",
                    )}
                  >
                    {step.title}
                    {step.done ? <span className="sr-only"> (listo)</span> : null}
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ),
          )}
        </ol>
      </section>
    </GlassPanel>
  );
}
