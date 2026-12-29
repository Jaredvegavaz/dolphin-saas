"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn, DolphinLogo } from "@dolphin/ui";
import { ShynessProvider, useShyness } from "./shyness";
import { PANEL_REST, type PanelSide } from "./tide";
import { contentShift } from "./useTide";
import { WaterPanel } from "./WaterPanel";
import styles from "./water.module.css";

/**
 * Screen shared by login and registration: the form on one side and the dolphin, always looking
 * at it, on the other. It lives in their common layout, so going from one to the other keeps the
 * water alive and lets it cross over.
 */
export function WaterCard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const side: PanelSide = pathname === "/registro" ? "left" : "right";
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
          "relative flex min-h-dvh w-full flex-col overflow-hidden bg-[var(--glass-plane-3)] lg:flex-row lg:items-stretch",
          side === "left" && "lg:justify-end",
        )}
      >
        <WaterPanel side={side} rootRef={rootRef} />
        <div className="flex w-full flex-1 flex-col px-6 pt-6 pb-8 sm:px-8 lg:w-[44%] lg:flex-none lg:px-10 lg:py-10">
          <div
            key={side}
            className={cn(styles.formIn, "mx-auto flex w-full max-w-[26rem] flex-1 flex-col")}
          >
            <Link
              href="/"
              aria-label="Ir al inicio de dolphin"
              className="spatial-focus-ring inline-flex min-h-11 w-fit items-center rounded-[var(--radius-control)]"
            >
              <DolphinLogo size="md" />
            </Link>
            <div className="flex flex-1 flex-col justify-center gap-6 py-8">{children}</div>
          </div>
        </div>
      </div>
    </ShynessProvider>
  );
}
