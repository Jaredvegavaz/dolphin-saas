"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@dolphin/ui";
import { ShynessProvider, useShyness } from "./shyness";
import { PANEL_REST, type PanelSide } from "./tide";
import { contentShift } from "./useTide";
import { WaterPanel } from "./WaterPanel";
import styles from "./water.module.css";

/**
 * Card shared by login and registration. It lives in their common layout, so
 * going from one to the other keeps the water alive and lets it cross over.
 */
export function WaterCard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const side: PanelSide = pathname === "/registro" ? "right" : "left";
  const rootRef = useRef<HTMLDivElement>(null);
  const shyness = useShyness(side);
  const [firstShift] = useState(() => contentShift(PANEL_REST[side].center));

  return (
    <ShynessProvider value={shyness}>
      <div
        ref={rootRef}
        style={{ "--panel-shift": firstShift } as CSSProperties}
        className={cn(
          styles.water,
          "relative flex w-full max-w-md flex-col overflow-hidden rounded-[var(--radius-window)] bg-[var(--glass-plane-3)] shadow-[var(--glass-rim-specular),var(--elevation-3)]",
          "lg:min-h-[44rem] lg:max-w-5xl lg:flex-row lg:items-center",
          side === "left" && "lg:justify-end",
        )}
      >
        <WaterPanel side={side} rootRef={rootRef} />
        <div
          key={side}
          className={cn(styles.formIn, "flex w-full flex-col gap-5 px-6 pt-4 pb-7 sm:px-8 lg:w-[45%] lg:px-10 lg:py-10")}
        >
          {children}
        </div>
      </div>
    </ShynessProvider>
  );
}
