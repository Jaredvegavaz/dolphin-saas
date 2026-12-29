import type { ReactNode } from "react";
import { SpatialCanvas } from "@dolphin/ui";
import { WaterCard } from "@/components/auth/water/WaterCard";

export default function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <SpatialCanvas as="main" className="min-h-dvh">
      <WaterCard>{children}</WaterCard>
    </SpatialCanvas>
  );
}
