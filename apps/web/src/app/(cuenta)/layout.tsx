import type { ReactNode } from "react";
import { SpatialCanvas } from "@dolphin/ui";
import { WaterCard } from "@/components/auth/water/WaterCard";

export default function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen items-center justify-center px-4 py-6 lg:py-10"
    >
      <WaterCard>{children}</WaterCard>
    </SpatialCanvas>
  );
}
