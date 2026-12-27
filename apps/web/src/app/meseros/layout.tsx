import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SpatialCanvas } from "@dolphin/ui";
import { PrintBridge } from "@/components/printing/PrintBridge";
import { appIdentity, appViewport } from "@/lib/apps";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { ...appIdentity("meseros"), title: "Meseros" };
export const viewport: Viewport = appViewport("meseros");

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
