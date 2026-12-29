import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicStorefrontBySlug } from "@/actions/storefront-public-queries";
import { StorefrontClient } from "@/components/storefront/StorefrontClient";
import { buildStorefrontMetadata } from "@/lib/storefront/page-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPublicStorefrontBySlug(slug);
  if (!data) {
    return { title: "Tienda no encontrada" };
  }
  const { organizationName, tagline } = data.storefront;
  return buildStorefrontMetadata(data.storefront, {
    title: organizationName,
    description: tagline ?? `Mira el menú de ${organizationName} y pide desde aquí.`,
  });
}

export default async function PublicStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bootstrap = await getPublicStorefrontBySlug(slug);
  if (!bootstrap) {
    notFound();
  }
  // Someone arrived with the link the restaurant had before.
  if (bootstrap.storefront.slug !== slug) redirect(`/r/${bootstrap.storefront.slug}`);

  return <StorefrontClient bootstrap={bootstrap} />;
}
