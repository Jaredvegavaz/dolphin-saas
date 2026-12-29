import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button, GlassPanel } from "@dolphin/ui";
import { FOUNDER_PLACES } from "@/lib/founder-terms";

export interface TrialCalloutBandProps {
  isAuthenticated?: boolean;
}

/** Invites restaurants to the founding partners programme. */
export function TrialCalloutBand({
  isAuthenticated = false,
}: TrialCalloutBandProps) {
  return (
    <section aria-labelledby="socios-titulo">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-6 p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex max-w-xl min-w-0 flex-col gap-2.5">
          <h2
            id="socios-titulo"
            className="min-w-0 break-words font-sans text-2xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] text-balance sm:text-3xl"
          >
            Buscamos {FOUNDER_PLACES} restaurantes Socios Fundadores
          </h2>
          <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
            60 días gratis y descuento de por vida, a cambio de que nos
            cuentes todo lo que falle o haga falta. Dolphin es nuevo y todavía
            puede fallar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAuthenticated ? (
            <Button asChild variant="primary" size="lg">
              <Link href="/app">
                <span>Ir a mi restaurante</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="primary" size="lg">
              <Link href="/socios-fundadores">
                <span>Ver condiciones</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      </GlassPanel>
    </section>
  );
}
