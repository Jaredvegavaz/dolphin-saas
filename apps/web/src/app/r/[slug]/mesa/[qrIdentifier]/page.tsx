import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicQrTableBootstrap } from "@/actions/storefront-public-queries";
import { QrTableOrderClient } from "@/components/storefront/QrTableOrderClient";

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
  return {
    title: `${data.table.name} · ${data.storefront.organizationName}`,
    description: `Ordena desde ${data.table.name} en ${data.storefront.branchName}.`,
  };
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

  return <QrTableOrderClient bootstrap={bootstrap} />;
}
