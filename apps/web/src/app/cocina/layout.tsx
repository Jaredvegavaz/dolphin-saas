import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SpatialCanvas } from "@dolphin/ui";

export const metadata: Metadata = {
  title: "Cocina KDS",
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
      {children}
    </SpatialCanvas>
  );
}
