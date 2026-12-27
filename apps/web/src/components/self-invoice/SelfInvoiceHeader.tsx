"use client";

import Link from "next/link";
import { Check, FileCheck2, ReceiptText, ShieldCheck } from "lucide-react";
import { DolphinLogo, GlassPanel, cn } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import type { SelfInvoiceStep } from "./types";

const STEP_ORDER: ReadonlyArray<{
  key: SelfInvoiceStep;
  label: string;
  icon: typeof ReceiptText;
}> = [
  { key: "lookup", label: "1. Tu ticket", icon: ReceiptText },
  { key: "fiscal", label: "2. Datos fiscales", icon: ShieldCheck },
  { key: "stamped", label: "3. CFDI 4.0", icon: FileCheck2 },
];

const STEP_INDEX: Record<SelfInvoiceStep, number> = {
  lookup: 0,
  fiscal: 1,
  stamped: 2,
};

export function SelfInvoiceHeader({
  currentStep,
}: {
  currentStep: SelfInvoiceStep;
}) {
  const activeIdx = STEP_INDEX[currentStep];

  return (
    <GlassPanel
      plane={2}
      radius="window"
      className="p-5 sm:p-6 print:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Link
            href="/"
            aria-label="Ir al inicio de dolphin"
            className="spatial-focus-ring inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)]"
          >
            <DolphinLogo variant="markOnly" size="lg" />
          </Link>
          <div>
            <h1 className="text-xl font-medium tracking-tight text-[var(--ink-primary)] sm:text-2xl">
              {esMxMessages.selfInvoice.title}
            </h1>
            <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
              {esMxMessages.selfInvoice.subtitle}
            </p>
          </div>
        </div>

        <nav
          aria-label="Progreso de autofacturación"
          className="flex flex-wrap items-center gap-2 print:hidden"
        >
          {STEP_ORDER.map((step, idx) => {
            const Icon = step.icon;
            const isCompleted = idx < activeIdx;
            const isCurrent = idx === activeIdx;

            return (
              <div
                key={step.key}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border px-3.5 py-2 text-xs font-medium transition-[background-color,border-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                  isCurrent
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--ink-primary)]"
                    : isCompleted
                      ? "border-[var(--status-available)] bg-[var(--status-available-soft)] text-[var(--ink-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-muted)]",
                )}
              >
                {isCompleted ? (
                  <Check
                    className="h-4 w-4 text-[var(--status-available)]"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                ) : (
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      isCurrent
                        ? "text-[var(--accent-secondary)]"
                        : "text-[var(--ink-muted)]",
                    )}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                )}
                <span>{step.label}</span>
              </div>
            );
          })}
        </nav>
      </div>
    </GlassPanel>
  );
}
