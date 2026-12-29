"use client";

import { useId, useState, type RefObject } from "react";
import { cn } from "@dolphin/ui";
import { Mascot } from "./Mascot";
import {
  PANEL_REST,
  bandPath,
  bodyPath,
  createEdge,
  surfacePath,
  type PanelSide,
} from "./tide";
import {
  BAND_AMPLITUDE,
  BAND_LEVEL,
  BAND_SURFACE,
  EDGE_AMPLITUDE,
  FOAM_GAP,
  PANEL_SURFACE,
  useTide,
} from "./useTide";
import styles from "./water.module.css";

const DROP_COUNT = 14;

/** Shapes of the first paint; afterwards the tide loop owns the `d` attributes. */
function firstPaint(side: PanelSide) {
  const start = createEdge(PANEL_REST[side].start, EDGE_AMPLITUDE);
  const end = createEdge(PANEL_REST[side].end, EDGE_AMPLITUDE);
  const band = createEdge(BAND_LEVEL, BAND_AMPLITUDE).position;

  return {
    body: bodyPath(start.position, end.position),
    foam: bodyPath(
      start.position.map((x) => x - FOAM_GAP),
      end.position.map((x) => x + FOAM_GAP),
    ),
    surface: surfacePath(PANEL_SURFACE, 0, 9),
    band: bandPath(band),
    bandFoam: bandPath(band.map((y) => y + FOAM_GAP * 2)),
    bandSurface: surfacePath(BAND_SURFACE, 0, 18),
  };
}

const SVG_PROPS = {
  viewBox: "0 0 1000 1000",
  preserveAspectRatio: "none",
  "aria-hidden": true,
} as const;

/** Deep jade water with the dolphin: half of the screen on desktop, a band on phones. */
export function WaterPanel({
  side,
  rootRef,
}: {
  side: PanelSide;
  rootRef: RefObject<HTMLElement | null>;
}) {
  const id = useId();
  const [shapes] = useState(() => firstPaint(side));
  useTide(rootRef, side);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative z-10 h-52 shrink-0 lg:absolute lg:inset-0 lg:h-auto"
    >
      <svg {...SVG_PROPS} className="absolute inset-0 hidden h-full w-full lg:block">
        <path data-tide="foam" d={shapes.foam} fill="var(--water-foam)" />
        <path data-tide="body" d={shapes.body} fill="var(--water-deep)" />
      </svg>
      <svg {...SVG_PROPS} className="absolute inset-0 h-full w-full lg:hidden">
        <path data-tide="band-foam" d={shapes.bandFoam} fill="var(--water-foam)" />
        <path data-tide="band" d={shapes.band} fill="var(--water-deep)" />
      </svg>

      <div className="absolute inset-0 flex items-center justify-center lg:right-auto lg:w-[54%] lg:translate-x-[var(--panel-shift)]">
        <Mascot side={side} className="w-52 lg:w-[min(80%,110vh)]" />
      </div>

      {/* Front water, clipped to the panel: the dolphin dives into it when it greets. */}
      <svg {...SVG_PROPS} className="absolute inset-0 hidden h-full w-full lg:block">
        <clipPath id={`${id}-clip`}>
          <path data-tide="body" d={shapes.body} />
        </clipPath>
        <path
          data-tide="surface"
          d={shapes.surface}
          clipPath={`url(#${id}-clip)`}
          fill="var(--water-shallow)"
        />
      </svg>
      <svg {...SVG_PROPS} className="absolute inset-0 h-full w-full lg:hidden">
        <clipPath id={`${id}-band-clip`}>
          <path data-tide="band" d={shapes.band} />
        </clipPath>
        <path
          data-tide="band-surface"
          d={shapes.bandSurface}
          clipPath={`url(#${id}-band-clip)`}
          fill="var(--water-shallow)"
        />
      </svg>

      {Array.from({ length: DROP_COUNT }, (_, index) => (
        <span
          key={index}
          data-tide="drop"
          className={cn(styles.drop, "absolute top-0 left-0 hidden h-3 w-3 rounded-[var(--radius-pill)] opacity-0 lg:block")}
        />
      ))}
    </div>
  );
}
