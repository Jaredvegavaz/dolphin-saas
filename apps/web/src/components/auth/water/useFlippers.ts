"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { showFrame } from "./strip";
import type { PanelSide } from "./tide";

export const FLIPPER_FRAMES = 8;
const FLIPPER_MS = 340;

export const FLIPPER_SHEET: Record<PanelSide, string> = {
  left: "/mascota/delfin-tapa-derecha.webp",
  right: "/mascota/delfin-tapa-izquierda.webp",
};

/**
 * Raises the flippers over the eyes and lowers them again, frame by frame.
 * `data-flippers` on the body tells the styles which picture to show.
 */
export function useFlippers({
  bodyRef,
  flippersRef,
  side,
  covered,
  reduced,
}: {
  bodyRef: RefObject<HTMLDivElement | null>;
  flippersRef: RefObject<HTMLDivElement | null>;
  side: PanelSide;
  covered: boolean;
  reduced: boolean;
}) {
  /** 0 with the flippers down, 1 with the eyes covered. */
  const raisedRef = useRef(0);
  const lastSideRef = useRef(side);
  const sheetRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const sheet = new window.Image();
    sheet.src = FLIPPER_SHEET[side];
    sheetRef.current = sheet;
  }, [side]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const flippers = flippersRef.current;
    if (!body || !flippers) return;

    const show = (raised: number) => {
      raisedRef.current = raised;
      if (raised === 0) {
        delete body.dataset.flippers;
        return;
      }
      const frame = Math.max(1, Math.round(raised * FLIPPER_FRAMES));
      showFrame(flippers, frame - 1, FLIPPER_FRAMES);
      body.dataset.flippers = raised === 1 ? "covering" : "moving";
    };

    const target = covered ? 1 : 0;
    const from = raisedRef.current;
    const changedSide = lastSideRef.current !== side;
    lastSideRef.current = side;
    const sheet = sheetRef.current;
    if (changedSide || reduced || !sheet?.complete || sheet.naturalWidth === 0) {
      show(target);
      return;
    }
    if (from === target) return;

    const duration = FLIPPER_MS * Math.abs(target - from);
    const startedAt = performance.now();
    let request = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
      const eased = 1 - (1 - progress) ** 2;
      show(progress === 1 ? target : from + (target - from) * eased);
      if (progress < 1) request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [bodyRef, flippersRef, side, covered, reduced]);
}
