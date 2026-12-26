import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SpatialCanvas } from "@dolphin/ui";
import { PrintBridge } from "@/components/printing/PrintBridge";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Meseros",
  description:
    "PWA móvil de piso para meseros: radar de mesas, pedidos a cocina, listos para entregar y avisos en tiempo real.",
  appleWebApp: {
    capable: true,
    title: "Dolphin Meseros",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default async function MeserosLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireTenantContext();

  return (
    <SpatialCanvas as="div" className="min-h-[100dvh] pb-24">
      <PrintBridge canOpenPrinters={false} />
      {children}
    </SpatialCanvas>
  );
}
