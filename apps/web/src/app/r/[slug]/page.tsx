import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicStorefrontBySlug } from "@/actions/storefront-public-queries";
import { StorefrontClient } from "@/components/storefront/StorefrontClient";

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
  return {
    title: `${data.storefront.organizationName} · ${data.storefront.branchName}`,
    description:
      data.storefront.tagline ??
      "Ordena directo desde nuestra cocina sin comisiones extra.",
  };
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

  return <StorefrontClient bootstrap={bootstrap} />;
}
