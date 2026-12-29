import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicOrderTrackingByToken } from "@/actions/storefront-public-queries";
import { OrderTrackingClient } from "@/components/storefront/OrderTrackingClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; trackingToken: string }>;
}): Promise<Metadata> {
  const { slug, trackingToken } = await params;
  const order = await getPublicOrderTrackingByToken(slug, trackingToken);
  if (!order) {
    return { title: "Pedido no encontrado" };
  }
  return {
    title: { absolute: `Pedido #${order.dailyFolio} · ${order.organizationName}` },
    description: "Seguimiento en vivo de tu pedido.",
  };
}

export default async function PublicOrderTrackingPage({
  params,
}: {
  params: Promise<{ slug: string; trackingToken: string }>;
}) {
  const { slug, trackingToken } = await params;
  const order = await getPublicOrderTrackingByToken(slug, trackingToken);
  if (!order) {
    notFound();
  }

  return <OrderTrackingClient initialOrder={order} trackingToken={trackingToken} />;
}
