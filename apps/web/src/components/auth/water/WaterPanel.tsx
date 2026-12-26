"use client";

import { useId, useState, type RefObject } from "react";
import Link from "next/link";
import { DolphinLogo, cn } from "@dolphin/ui";
import { ReefScene } from "./ReefScene";
import {
  PANEL_REST,
  bandPath,
  bodyPath,
  createEdge,
  linePath,
  surfacePath,
  type PanelSide,
} from "./tide";
import {
  BAND_AMPLITUDE,
  BAND_LEVEL,
  BAND_SURFACE,
  CURRENTS,
  EDGE_AMPLITUDE,
  FOAM_GAP,
  PANEL_SURFACE,
  currentNodes,
  useTide,
} from "./useTide";
import styles from "./water.module.css";

const DROP_COUNT = 14;

const WORDS: Record<PanelSide, { title: string; text: string }> = {
  left: { title: "Hola de nuevo.", text: "Tu restaurante te espera." },
  right: { title: "Bienvenido a bordo.", text: "Tu restaurante empieza aquí." },
};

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
    currents: CURRENTS.map((share) =>
      linePath(currentNodes(start, end, share), "vertical"),
    ),
    surface: surfacePath(PANEL_SURFACE, 0, 9),
    band: bandPath(band),
    bandFoam: bandPath(band.map((y) => y + FOAM_GAP * 2)),
    bandSurface: surfacePath(BAND_SURFACE, 0, 18),
  };
}

function WaterGradient({ id }: { id: string }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="350" y1="0" x2="650" y2="1000">
      <stop offset="0" stopColor="var(--water-abyss)" />
      <stop offset="0.42" stopColor="var(--water-deep)" />
      <stop offset="0.76" stopColor="var(--water-mid)" />
      <stop offset="1" stopColor="var(--water-shallow)" />
    </linearGradient>
  );
}

const SVG_PROPS = {
  viewBox: "0 0 1000 1000",
  preserveAspectRatio: "none",
  "aria-hidden": true,
} as const;

/** Living water of the access card: a side panel on desktop, a band on phones. */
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
  const words = WORDS[side];

  return (
    <div className="pointer-events-none relative z-10 h-48 shrink-0 lg:absolute lg:inset-0 lg:h-auto">
      <svg {...SVG_PROPS} className="absolute inset-0 hidden h-full w-full lg:block">
        <defs>
          <WaterGradient id={`${id}-water`} />
        </defs>
        <path data-tide="foam" d={shapes.foam} fill="var(--water-shallow)" fillOpacity="0.32" />
        <path data-tide="body" d={shapes.body} fill={`url(#${id}-water)`} />
        {shapes.currents.map((path, index) => (
          <path
            key={CURRENTS[index]}
            data-tide="current"
            d={path}
            fill="none"
            stroke="var(--water-foam)"
            strokeOpacity={0.1 + (index % 2) * 0.07}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <svg {...SVG_PROPS} className="absolute inset-0 h-full w-full lg:hidden">
        <defs>
          <WaterGradient id={`${id}-band`} />
        </defs>
        <path data-tide="band-foam" d={shapes.bandFoam} fill="var(--water-shallow)" fillOpacity="0.32" />
        <path data-tide="band" d={shapes.band} fill={`url(#${id}-band)`} />
      </svg>

      <div
        className={cn(
          styles.onWater,
          "absolute inset-0 flex flex-col px-6 pt-5",
          "lg:right-auto lg:w-[44%] lg:translate-x-[var(--panel-shift)] lg:px-10 lg:pt-10",
        )}
      >
        <Link
          href="/"
          aria-label="Ir al inicio de dolphin"
          className="spatial-focus-ring pointer-events-auto inline-flex min-h-11 w-fit items-center rounded-[var(--radius-control)]"
        >
          <DolphinLogo size="md" />
        </Link>
        <div key={side} className={cn(styles.wordsIn, "mt-14 hidden flex-col gap-3 lg:flex")}>
          <p className="text-5xl leading-[1.05] font-semibold tracking-[-0.03em] text-[var(--water-ink)]">
            {words.title}
          </p>
          <p className="text-base text-[var(--water-ink-soft)]">{words.text}</p>
        </div>
        <ReefScene side={side} className="absolute right-3 bottom-8 h-38 w-auto sm:right-1/2 sm:translate-x-1/2 lg:inset-x-0 lg:right-auto lg:bottom-[5%] lg:h-auto lg:w-full lg:translate-x-0 lg:px-3" />
      </div>

      {/* Front water, clipped to the panel, so the figures look half sunk. */}
      <svg {...SVG_PROPS} className="absolute inset-0 hidden h-full w-full lg:block">
        <clipPath id={`${id}-clip`}>
          <path data-tide="body" d={shapes.body} />
        </clipPath>
        <path
          data-tide="surface"
          d={shapes.surface}
          clipPath={`url(#${id}-clip)`}
          fill="var(--water-shallow)"
          fillOpacity="0.62"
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
          fillOpacity="0.62"
        />
      </svg>

      {Array.from({ length: DROP_COUNT }, (_, index) => (
        <span
          key={index}
          data-tide="drop"
          aria-hidden="true"
          className={cn(styles.drop, "absolute top-0 left-0 hidden h-3 w-3 rounded-full opacity-0 lg:block")}
        />
      ))}
    </div>
  );
}
