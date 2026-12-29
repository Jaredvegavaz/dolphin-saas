import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SpatialCanvas } from "@dolphin/ui";
import { PrintBridge } from "@/components/printing/PrintBridge";
import { appIdentity, appViewport } from "@/lib/apps";

export const metadata: Metadata = { ...appIdentity("cocina"), title: "Cocina" };
export const viewport: Viewport = appViewport("cocina");

export const dynamic = "force-dynamic";

export default function CocinaLayout({ children }: { children: ReactNode }) {
  return (
    <SpatialCanvas theme="spatial-dark" className="min-h-dvh">
      <PrintBridge canOpenPrinters={false} />
      {children}
    </SpatialCanvas>
  );
}
