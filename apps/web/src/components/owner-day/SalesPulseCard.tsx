import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { GlassPanel } from "@dolphin/ui";
import type { SalesPulse } from "@/lib/owner-day-query";
import { ChangeText } from "./ChangeText";
import { formatPesos } from "./format";

/** The first thing the owner sees: how today is going, with the way to the detail. */
export function SalesPulseCard({ pulse, branches }: { pulse: SalesPulse; branches: number }) {
  return (
    <Link href="/app/mi-dia" className="spatial-focus-ring block rounded-[var(--radius-card)]">
      <GlassPanel
        plane={1}
        radius="card"
        className="spatial-hover-glass flex items-center justify-between gap-4 p-4 sm:p-5"
      >
        <span className="flex flex-col gap-1">
          <span className="text-sm text-[var(--ink-secondary)]">
            Venta de hoy{branches > 1 ? ` en tus ${branches} sucursales` : ""}
          </span>
          <span className="text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {formatPesos(pulse.salesCents)}
          </span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-sm text-[var(--ink-secondary)]">
            <ChangeText changePct={pulse.changePct} />
            {pulse.changePct === null
              ? "la semana pasada a esta hora"
              : `que hace una semana a esta hora (${formatPesos(pulse.lastWeekCents)})`}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-[var(--ink-primary)]">
          Ver mi día
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </GlassPanel>
    </Link>
  );
}
