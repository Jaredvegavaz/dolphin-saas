"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useSpatialReducedMotion } from "@dolphin/ui";
import { PLUNGE_EVENT } from "./strip";
import {
  PANEL_REST,
  TIDE_SIZE,
  TIDE_STEP,
  bandPath,
  bodyPath,
  createEdge,
  edgeAt,
  linePath,
  pushEdge,
  stepEdge,
  surfacePath,
  type PanelSide,
  type TideEdge,
} from "./tide";

export const EDGE_AMPLITUDE = 64;
export const BAND_AMPLITUDE = 60;
export const BAND_LEVEL = 860;
export const PANEL_SURFACE = 855;
export const BAND_SURFACE = 660;
export const FOAM_GAP = 26;
export const CURRENTS = [0.16, 0.32, 0.5, 0.68, 0.84] as const;

const CONTENT_WIDTH = 440;
const DESKTOP_QUERY = "(min-width: 64rem)";
const LEAD_STIFFNESS = 62;
const TRAIL_STIFFNESS = 30;

/** Horizontal place of the panel content, as a share of its own width. */
export function contentShift(center: number): string {
  return `${(((center - CONTENT_WIDTH / 2) / CONTENT_WIDTH) * 100).toFixed(2)}%`;
}

export function currentNodes(start: TideEdge, end: TideEdge, share: number): number[] {
  return start.position.map((x, index) => {
    const width = (end.position[index] ?? x) - x;
    return x + width * share;
  });
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  size: number;
}

/** Elements are found by `data-tide`, so one loop can move all of them. */
function collect(root: HTMLElement) {
  const all = <T extends Element>(name: string) =>
    Array.from(root.querySelectorAll<T>(`[data-tide="${name}"]`));
  return {
    body: all<SVGPathElement>("body"),
    foam: all<SVGPathElement>("foam"),
    currents: all<SVGPathElement>("current"),
    band: all<SVGPathElement>("band"),
    bandFoam: all<SVGPathElement>("band-foam"),
    surface: all<SVGPathElement>("surface"),
    bandSurface: all<SVGPathElement>("band-surface"),
    drops: all<HTMLElement>("drop"),
  };
}

function draw(elements: readonly Element[], path: string) {
  for (const element of elements) element.setAttribute("d", path);
}

const shifted = (edge: TideEdge, by: number) => edge.position.map((x) => x + by);

/** Runs the water of the access card and slides it to the requested side. */
export function useTide(rootRef: RefObject<HTMLElement | null>, side: PanelSide) {
  const reduced = useSpatialReducedMotion();
  const sideRef = useRef(side);
  const lastSideRef = useRef(side);

  useEffect(() => {
    sideRef.current = side;
  }, [side]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const parts = collect(root);
    const from = PANEL_REST[reduced ? sideRef.current : lastSideRef.current];
    const start = createEdge(from.start, EDGE_AMPLITUDE);
    const end = createEdge(from.end, EDGE_AMPLITUDE);
    const band = createEdge(BAND_LEVEL, BAND_AMPLITUDE);
    let center = from.center;
    let centerVelocity = 0;
    let time = 0;

    const render = () => {
      if (desktop.matches) {
        draw(parts.body, bodyPath(start.position, end.position));
        draw(parts.foam, bodyPath(shifted(start, -FOAM_GAP), shifted(end, FOAM_GAP)));
        parts.currents.forEach((element, index) => {
          const share = CURRENTS[index] ?? 0.5;
          element.setAttribute("d", linePath(currentNodes(start, end, share), "vertical"));
        });
        draw(parts.surface, surfacePath(PANEL_SURFACE, time, 9));
        root.style.setProperty("--panel-shift", contentShift(center));
      } else {
        draw(parts.band, bandPath(band.position));
        draw(parts.bandFoam, bandPath(shifted(band, FOAM_GAP * 2)));
        draw(parts.bandSurface, surfacePath(BAND_SURFACE, time, 18));
      }
    };

    const desktop = window.matchMedia(DESKTOP_QUERY);
    if (reduced) {
      lastSideRef.current = side;
      render();
      desktop.addEventListener("change", render);
      return () => desktop.removeEventListener("change", render);
    }

    const pool: Array<Drop | null> = parts.drops.map(() => null);
    let size = root.getBoundingClientRect();
    const observer = new ResizeObserver(() => {
      size = root.getBoundingClientRect();
    });
    observer.observe(root);

    const splash = (count: number, strength: number, toLeft: boolean) => {
      if (!desktop.matches) return;
      const edge = toLeft ? start : end;
      for (let made = 0; made < count; made += 1) {
        const free = pool.indexOf(null);
        if (free < 0) return;
        const at = 0.12 + Math.random() * 0.76;
        pool[free] = {
          x: (edgeAt(edge, at) / TIDE_SIZE) * size.width,
          y: at * size.height,
          vx: (toLeft ? -1 : 1) * (30 + Math.random() * 60) * strength,
          vy: -(40 + Math.random() * 70) * strength,
          age: 0,
          size: 0.6 + Math.random() * 0.8,
        };
      }
    };

    /** Drops thrown up on both sides of the mascot when it breaks the surface. */
    const onPlunge = (event: Event) => {
      if (!desktop.matches || !(event.target instanceof Element)) return;
      const bounds = root.getBoundingClientRect();
      const mascot = event.target.getBoundingClientRect();
      const middle = mascot.left + mascot.width / 2 - bounds.left;
      for (let made = 0; made < 7; made += 1) {
        const free = pool.indexOf(null);
        if (free < 0) return;
        const aside = (made / 6) * 2 - 1;
        pool[free] = {
          x: middle + aside * mascot.width * 0.3,
          y: (PANEL_SURFACE / TIDE_SIZE) * bounds.height,
          vx: aside * (60 + Math.random() * 60),
          vy: -(120 + Math.random() * 90),
          age: 0,
          size: 0.6 + Math.random() * 0.7,
        };
      }
    };
    root.addEventListener(PLUNGE_EVENT, onPlunge);

    const moveDrops = (delta: number) => {
      pool.forEach((drop, index) => {
        const element = parts.drops[index];
        if (!drop || !element) return;
        drop.age += delta;
        drop.vy += 170 * delta;
        drop.x += drop.vx * delta;
        drop.y += drop.vy * delta;
        const life = 1 - drop.age / 1.3;
        if (life <= 0) {
          pool[index] = null;
          element.style.opacity = "0";
          return;
        }
        const scale = drop.size * Math.min(1, life * 2);
        element.style.opacity = "1";
        element.style.transform = `translate(${drop.x}px, ${drop.y}px) rotate(${Math.atan2(drop.vy, drop.vx)}rad) scale(${scale * 1.25}, ${scale * 0.85})`;
      });
    };

    const onPointerMove = (event: PointerEvent) => {
      const bounds = root.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;
      if (y < 0 || y > 1) return;
      const edge = sideRef.current === "right" ? start : end;
      if (Math.abs(edgeAt(edge, y) / TIDE_SIZE - x) > 0.05) return;
      const push = Math.max(-14, Math.min(14, event.movementX));
      pushEdge(edge, y, push * 5);
    };
    root.addEventListener("pointermove", onPointerMove, { passive: true });

    let frame = 0;
    let previous = performance.now();
    let pending = 0;
    let nextDrop = 1.2;
    const tick = (now: number) => {
      const delta = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      pending += delta;
      const target = PANEL_REST[sideRef.current];
      const goingRight = sideRef.current === "right";
      if (lastSideRef.current !== sideRef.current) {
        lastSideRef.current = sideRef.current;
        pushEdge(band, goingRight ? 0.8 : 0.2, 900);
        // While crossing, the drops fly ahead of the edge that leads.
        splash(14, 1.9, !goingRight);
      }
      while (pending >= TIDE_STEP) {
        pending -= TIDE_STEP;
        time += TIDE_STEP;
        stepEdge(start, target.start, time, EDGE_AMPLITUDE, goingRight ? TRAIL_STIFFNESS : LEAD_STIFFNESS);
        stepEdge(end, target.end, time, EDGE_AMPLITUDE, goingRight ? LEAD_STIFFNESS : TRAIL_STIFFNESS);
        stepEdge(band, BAND_LEVEL, time, BAND_AMPLITUDE, 40);
        centerVelocity += (44 * (target.center - center) - 12.5 * centerVelocity) * TIDE_STEP;
        center += centerVelocity * TIDE_STEP;
      }
      if (time > nextDrop) {
        nextDrop = time + 0.9 + Math.random() * 1.2;
        splash(1 + Math.round(Math.random()), 1, goingRight);
      }
      moveDrops(delta);
      render();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener(PLUNGE_EVENT, onPlunge);
    };
    // Moving sides must not restart the loop; without motion it only redraws.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, rootRef, reduced ? side : null]);
}
