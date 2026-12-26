import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SpatialCanvas } from "@dolphin/ui";
import { PrintBridge } from "@/components/printing/PrintBridge";

export const metadata: Metadata = {
  title: "Cocina",
  description: "Pantalla industrial de cocina en tiempo real — dolphin",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Dolphin Cocina",
  },
};

export const dynamic = "force-dynamic";

export default function CocinaLayout({ children }: { children: ReactNode }) {
  return (
    <SpatialCanvas theme="spatial-dark" className="min-h-dvh">
      <PrintBridge canOpenPrinters={false} />
      {children}
    </SpatialCanvas>
  );
}
