"use client";

import { Check, FileCheck2, ReceiptText, ShieldCheck } from "lucide-react";
import { DolphinLogo, GlassPanel, StatusPill, cn } from "@dolphin/ui";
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
          <DolphinLogo variant="markOnly" size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
                {esMxMessages.selfInvoice.title}
              </h1>
              <StatusPill variant="occupied" size="sm">
                CFDI 4.0
              </StatusPill>
            </div>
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
                  "inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-pill)] border px-3.5 py-2 text-xs font-medium transition-[background-color,border-color,color] duration-150 ease-[var(--ease-out)]",
                  isCurrent
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--ink-primary)]"
                    : isCompleted
                      ? "border-[var(--status-available)] bg-[var(--status-available-soft)] text-[var(--ink-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-muted)]",
                )}
              >
                {isCompleted ? (
                  <Check
                    className="h-3.5 w-3.5 text-[var(--status-available)]"
                    aria-hidden="true"
                  />
                ) : (
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5",
                      isCurrent
                        ? "text-[var(--accent-secondary)]"
                        : "text-[var(--ink-muted)]",
                    )}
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
