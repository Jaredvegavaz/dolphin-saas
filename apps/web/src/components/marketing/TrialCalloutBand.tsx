import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button, GlassPanel } from "@dolphin/ui";

export interface TrialCalloutBandProps {
  isAuthenticated?: boolean;
}

/** Open free trial CTA band without invented pricing tiers. */
export function TrialCalloutBand({
  isAuthenticated = false,
}: TrialCalloutBandProps) {
  return (
    <section aria-labelledby="prueba-abierta-titulo">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-6 p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex max-w-xl min-w-0 flex-col gap-2.5">
          <h2
            id="prueba-abierta-titulo"
            className="min-w-0 break-words font-sans text-2xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] text-balance sm:text-3xl"
          >
            Prueba abierta sin costo para tu restaurante
          </h2>
          <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
            Registra tu organización, configura sucursales con IVA 16% o
            Frontera 8% y opera todos los módulos sin tarjeta ni planes
            cerrados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAuthenticated ? (
            <Button asChild variant="primary" size="lg">
              <Link href="/app">
                <span>Abrir panel operativo</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="primary" size="lg">
              <Link href="/registro">
                <span>Empezar prueba gratis</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </Button>
          )}

          <Button asChild variant="glass" size="lg">
            <Link href="/factura">Autofacturación</Link>
          </Button>
        </div>
      </GlassPanel>
    </section>
  );
}
