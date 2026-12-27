import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicQrTableBootstrap } from "@/actions/storefront-public-queries";
import { QrTableOrderClient } from "@/components/storefront/QrTableOrderClient";
import { buildStorefrontMetadata } from "@/lib/storefront/page-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; qrIdentifier: string }>;
}): Promise<Metadata> {
  const { slug, qrIdentifier } = await params;
  const data = await getPublicQrTableBootstrap(slug, qrIdentifier);
  if (!data) {
    return { title: "Mesa no encontrada" };
  }
  return buildStorefrontMetadata(data.storefront, {
    title: `${data.table.name} · ${data.storefront.organizationName}`,
    description: `Pide desde ${data.table.name} en ${data.storefront.organizationName}.`,
  });
}

export default async function QrTableSelfOrderPage({
  params,
}: {
  params: Promise<{ slug: string; qrIdentifier: string }>;
}) {
  const { slug, qrIdentifier } = await params;
  const bootstrap = await getPublicQrTableBootstrap(slug, qrIdentifier);
  if (!bootstrap) {
    notFound();
  }
  // A code printed before the restaurant changed its link.
  if (bootstrap.storefront.slug !== slug) {
    redirect(`/r/${bootstrap.storefront.slug}/mesa/${encodeURIComponent(qrIdentifier)}`);
  }

  return <QrTableOrderClient bootstrap={bootstrap} />;
}
