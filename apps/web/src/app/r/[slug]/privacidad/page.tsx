import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GlassPanel } from "@dolphin/ui";
import { getPublicStorefrontBySlug } from "@/actions/storefront-public-queries";
import { LegalList, LegalSection } from "@/components/marketing/LegalSection";
import { StorefrontContact } from "@/components/storefront/StorefrontIdentity";
import { StorefrontPage } from "@/components/storefront/StorefrontPage";
import { LEGAL_UPDATED, SERVICE_PROVIDERS } from "@/lib/legal";
import { buildStorefrontMetadata } from "@/lib/storefront/page-metadata";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const data = await getPublicStorefrontBySlug((await params).slug);
  if (!data) return { title: "Tienda no encontrada" };
  const { organizationName } = data.storefront;
  return buildStorefrontMetadata(data.storefront, {
    title: `Aviso de privacidad · ${organizationName}`,
    description: `Cómo usa ${organizationName} los datos de quienes piden en su página.`,
  });
}

/** The restaurant's own notice for people who order online: it is the one who answers for the data. */
export default async function StorefrontPrivacyPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await getPublicStorefrontBySlug(slug);
  if (!data) notFound();
  const { storefront } = data;
  if (storefront.slug !== slug) redirect(`/r/${storefront.slug}/privacidad`);
  const { organizationName, address, phone, whatsapp } = storefront;
  const hasContact = Boolean(address || phone || whatsapp);

  return (
    <StorefrontPage brandColor={storefront.brandColor} className="py-6 sm:py-10">
      <div className="mx-auto w-full max-w-[84ch] px-4 sm:px-8">
        <Link
          href={`/r/${storefront.slug}`}
          className="spatial-focus-ring mb-4 inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          Volver al menú
        </Link>
        <GlassPanel
          plane={2}
          radius="window"
          className="flex flex-col gap-7 p-6 text-base leading-relaxed text-[var(--ink-secondary)] sm:p-10"
        >
          <header className="flex flex-col gap-2">
            <h1 className="text-3xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] text-balance">
              Aviso de privacidad de {organizationName}
            </h1>
            <p className="text-sm text-[var(--ink-muted)]">
              Última actualización:{" "}
              <time dateTime={LEGAL_UPDATED.iso}>{LEGAL_UPDATED.label}</time>
            </p>
          </header>

          <LegalSection id="quien" title="Quién responde por tus datos">
            <p>
              {organizationName} es responsable de los datos que das al pedir en esta página.{" "}
              {hasContact
                ? "Estos son su domicilio y sus medios de contacto:"
                : "Pide su domicilio y sus medios de contacto directamente en el restaurante."}
            </p>
            <div className="-mx-4 empty:hidden sm:-mx-6">
              <StorefrontContact storefront={storefront} />
            </div>
          </LegalSection>

          <LegalSection id="datos" title="Qué datos y para qué">
            <LegalList>
              <li>
                Nombre, teléfono, correo si lo escribes y, a domicilio, tu dirección: para preparar,
                cobrar y entregar tu pedido, y contactarte sobre él.
              </li>
              <li>Tus pedidos y lo que gastas: para llevar tu historial y atender aclaraciones.</li>
              <li>
                Alergias que escribas en las notas: para que la cocina prepare tu pedido con cuidado. Es un
                dato sensible. Si no quieres darlo por escrito, díselo directamente al restaurante.
              </li>
            </LegalList>
            <p>
              Tu nombre, tu teléfono y tu dirección de entrega son necesarios para atenderte. Escribir tu
              correo o una alergia es opcional. Mandarte promociones es opcional y solo se hace
              si lo aceptas; puedes negarte o arrepentirte cuando quieras.
            </p>
          </LegalSection>

          <LegalSection id="compartir" title="Con quién se comparten">
            <p>
              No se venden. El restaurante usa Dolphin para recibir pedidos y guardar la información, y
              Dolphin usa a su vez {SERVICE_PROVIDERS.map((provider) => provider.name).join(" y ")}, que
              pueden tener sus equipos fuera de México. Solo pueden usarla para dar ese servicio. Fuera de
              eso, se entregan únicamente en los casos que permite la ley.
            </p>
          </LegalSection>

          <LegalSection id="derechos" title="Cómo consultar, corregir o borrar tus datos">
            <p>
              Escribe al restaurante o acude a él. También puedes oponerte a un uso,
              limitarlo o retirar tu consentimiento. Da tu nombre, un medio para contestarte, algo que
              acredite tu identidad y lo que necesitas. Es gratis.
            </p>
            <p>
              Debe contestarte en un máximo de 20 días hábiles y, si procede, cumplirlo en los 15 días
              hábiles siguientes. Si no contesta o no estás de acuerdo, puedes acudir a la Secretaría
              Anticorrupción y Buen Gobierno.
            </p>
          </LegalSection>

          <LegalSection id="cookies" title="Cookies y cambios">
            <p>
              Esta página solo usa lo necesario para funcionar. No tiene publicidad ni rastreadores. Los
              cambios a este aviso se publican aquí, con su fecha.
            </p>
          </LegalSection>
        </GlassPanel>
      </div>
    </StorefrontPage>
  );
}
