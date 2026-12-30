import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { GlassPanel, SpatialCanvas } from "@dolphin/ui";
import { LEGAL_UPDATED } from "@/lib/legal";
import { MarketingFooter } from "./MarketingFooter";
import { MarketingHeader } from "./MarketingHeader";

export interface LegalPageShellProps {
  title: string;
  lead: string;
  isAuthenticated?: boolean;
  children: ReactNode;
}

/** Shared spatial layout wrapper for Mexican legal compliance pages. */
export function LegalPageShell({
  title,
  lead,
  isAuthenticated = false,
  children,
}: LegalPageShellProps) {
  return (
    <SpatialCanvas as="div" className="overflow-x-clip">
      <MarketingHeader isAuthenticated={isAuthenticated} />

      <main className="mx-auto w-full max-w-[84ch] px-4 pt-8 pb-12 sm:px-8 sm:pt-12">
        <div className="mb-6">
          <Link
            href="/"
            className="spatial-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-medium text-[var(--ink-secondary)] transition-[color,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] motion-reduce:transition-none"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>Volver al inicio</span>
          </Link>
        </div>

        <GlassPanel
          plane={2}
          radius="window"
          className="flex flex-col gap-8 p-6 sm:p-10"
        >
          <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-6">
            <h1 className="min-w-0 break-words font-sans text-3xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] text-balance sm:text-4xl">
              {title}
            </h1>
            <p className="max-w-[65ch] text-base leading-relaxed text-[var(--ink-secondary)]">
              {lead}
            </p>
            <p className="text-sm text-[var(--ink-muted)]">
              Última actualización: <time dateTime={LEGAL_UPDATED.iso}>{LEGAL_UPDATED.label}</time>
            </p>
          </header>

          <div className="flex max-w-[65ch] flex-col gap-7 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">
            {children}
          </div>
        </GlassPanel>
      </main>

      <MarketingFooter />
    </SpatialCanvas>
  );
}
