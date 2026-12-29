import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button, SpatialCanvas } from "@dolphin/ui";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { ModulesOverview } from "@/components/marketing/ModulesOverview";
import { SpatialHeroPreview } from "@/components/marketing/SpatialHeroPreview";
import { TrialCalloutBand } from "@/components/marketing/TrialCalloutBand";
import { getServerSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Dolphin: sistema para restaurantes en México",
  description:
    "Punto de venta para restaurantes en México: caja, meseros, pantalla de cocina, inventario, costeo de recetas y tienda propia.",
};

export default async function HomePage() {
  const session = await getServerSession().catch(() => null);
  const isAuthenticated = Boolean(session);

  return (
    <SpatialCanvas as="div" className="overflow-x-clip">
      <MarketingHeader isAuthenticated={isAuthenticated} />

      <main className="mx-auto flex w-full max-w-[1360px] flex-col gap-16 px-4 py-8 sm:px-8 lg:py-12">
        <section
          aria-labelledby="hero-titulo"
          className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12"
        >
          <div className="flex min-w-0 flex-col gap-5">
            <h1
              id="hero-titulo"
              className="min-w-0 break-words font-sans text-4xl font-medium leading-[1.08] tracking-[-0.025em] text-[var(--ink-primary)] text-balance sm:text-5xl"
            >
              Opera mesas, cocina, inventario y caja
            </h1>

            <p className="max-w-[44ch] text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
              Para restaurantes en México, con una o varias sucursales. Incluye
              costeo de recetas y tienda propia. Facturación CFDI 4.0:
              próximamente.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isAuthenticated ? (
                <>
                  <Button asChild variant="primary" size="lg">
                    <Link href="/app">
                      <span>Ir a mi restaurante</span>
                      <ArrowRight
                        className="h-4 w-4"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                  <Button asChild variant="glass" size="lg">
                    <Link href="/pos">Abrir punto de venta</Link>
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild variant="primary" size="lg">
                    <Link href="/socios-fundadores">
                      <span>Ser Socio Fundador</span>
                      <ArrowRight
                        className="h-4 w-4"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                  <Button asChild variant="glass" size="lg">
                    <Link href="/login">Iniciar sesión</Link>
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <SpatialHeroPreview />
          </div>
        </section>

        <ModulesOverview />

        <TrialCalloutBand isAuthenticated={isAuthenticated} />
      </main>

      <MarketingFooter />
    </SpatialCanvas>
  );
}
