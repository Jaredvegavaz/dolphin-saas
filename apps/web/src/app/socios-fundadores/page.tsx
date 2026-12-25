import type { Metadata } from "next";
import Link from "next/link";
import { Button, GlassPanel, SpatialCanvas } from "@dolphin/ui";
import { FounderApplicationForm } from "@/components/founders/FounderApplicationForm";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import {
  FOUNDER_BENEFITS,
  FOUNDER_COMMITMENTS,
  FOUNDER_FINE_PRINT,
  FOUNDER_PLACES,
  FOUNDER_WARNINGS,
  type FounderCondition,
} from "@/lib/founder-terms";
import { getServerSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Socios Fundadores",
  description: `Buscamos ${FOUNDER_PLACES} restaurantes para estrenar Dolphin: primer mes gratis y descuento de por vida a cambio de tus comentarios.`,
};

const LINK_CLASS =
  "spatial-focus-ring rounded-[var(--radius-control)] underline decoration-[var(--border-subtle)] underline-offset-4 hover:text-[var(--ink-primary)]";

function ConditionList({
  id,
  title,
  items,
}: {
  id: string;
  title: string;
  items: readonly FounderCondition[];
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
        {title}
      </h2>
      <ul className="flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.title} className="flex flex-col gap-1">
            <h3 className="text-base font-medium text-[var(--ink-primary)]">{item.title}</h3>
            <p className="text-base leading-relaxed text-[var(--ink-secondary)]">{item.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function FoundersPage() {
  const session = await getServerSession().catch(() => null);

  return (
    <SpatialCanvas as="div" className="overflow-x-clip">
      <MarketingHeader isAuthenticated={Boolean(session)} />
      <main className="mx-auto flex w-full max-w-[1360px] flex-col gap-10 px-4 py-8 sm:px-8 lg:py-12">
        <header className="flex max-w-3xl flex-col gap-4">
          <h1 className="text-4xl font-medium leading-[1.08] tracking-[-0.025em] text-[var(--ink-primary)] text-balance sm:text-5xl">
            Buscamos {FOUNDER_PLACES} restaurantes Socios Fundadores
          </h1>
          <p className="text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
            Estrena Dolphin gratis el primer mes y conserva un descuento de por vida. A cambio,
            cuéntanos todo lo que falle, estorbe o haga falta.
          </p>
          <Button asChild variant="primary" size="lg" className="w-fit lg:hidden">
            <a href="#solicitud">Solicitar mi lugar</a>
          </Button>
        </header>

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
          <div className="flex flex-col gap-10">
            <ConditionList id="recibes" title="Lo que recibes" items={FOUNDER_BENEFITS} />
            <ConditionList
              id="saber"
              title="Lo que debes saber antes de entrar"
              items={FOUNDER_WARNINGS}
            />
            <ConditionList id="pedimos" title="Lo que te pedimos" items={FOUNDER_COMMITMENTS} />
            <section aria-labelledby="letra" className="flex flex-col gap-3">
              <h2
                id="letra"
                className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
              >
                También aplica
              </h2>
              <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                {FOUNDER_FINE_PRINT.map((line) => (
                  <li key={line}>{line}</li>
                ))}
                <li>
                  Usamos tus datos para revisar tu solicitud y contactarte. Consulta el{" "}
                  <Link href="/privacidad" className={LINK_CLASS}>
                    aviso de privacidad
                  </Link>{" "}
                  y los{" "}
                  <Link href="/terminos" className={LINK_CLASS}>
                    términos
                  </Link>
                  .
                </li>
              </ul>
            </section>
          </div>

          <GlassPanel id="solicitud" plane={2} radius="window" className="flex scroll-mt-20 flex-col gap-6 p-6 sm:p-8">
            <FounderApplicationForm />
            <p className="border-t border-[var(--border-subtle)] pt-4 text-sm text-[var(--ink-secondary)]">
              ¿Ya tienes tu código?{" "}
              <Link
                href="/registro"
                className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-1 font-medium text-[var(--accent-secondary)] hover:underline"
              >
                Crea tu cuenta
              </Link>
            </p>
          </GlassPanel>
        </div>
      </main>
      <MarketingFooter />
    </SpatialCanvas>
  );
}
