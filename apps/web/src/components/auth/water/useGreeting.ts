"use client";

import { useEffect, useRef, type RefObject } from "react";
import { LEAP_MS, PLUNGE_EVENT, showFrame } from "./strip";
import type { PanelSide } from "./tide";

export const WAVE_FRAMES = 7;
export const WAVE_SHEET: Record<PanelSide, string> = {
  left: "/mascota/delfin-saluda-derecha.webp",
  right: "/mascota/delfin-saluda-izquierda.webp",
};

/** Frames 1 to 4 raise the flipper; 4 to 7 swing it. */
const RAISED = 4;
const RAISE_MS = 280;
const SWING_MS = 340;
const SWINGS = 3;
const WAVE_MS = RAISE_MS * 2 + SWING_MS * SWINGS;

const SOMERSAULT_MS = 1300;
const ENTRY_DELAY_MS = 350;
/** After this long loading, a greeting would come out of nowhere. */
const TOO_LATE_MS = 4000;

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** Frame of the wave at a given moment; 0 is the resting pose. */
export function waveFrame(elapsed: number): number {
  const swinging = elapsed - RAISE_MS;
  if (swinging >= 0 && swinging <= SWING_MS * SWINGS) {
    const swing = (1 - Math.cos((swinging / SWING_MS) * Math.PI * 2)) / 2;
    return RAISED + Math.round(swing * (WAVE_FRAMES - RAISED));
  }
  const raised = Math.min(elapsed, WAVE_MS - elapsed) / RAISE_MS;
  return Math.round(Math.max(0, raised) * RAISED);
}

function somersault(body: HTMLElement, side: PanelSide): Animation {
  // Backwards, so the nose goes up first.
  const turn = side === "left" ? -1 : 1;
  const at = (y: number, degrees: number) => `translateY(${y}%) rotate(${turn * degrees}deg)`;
  return body.animate(
    [
      { transform: at(0, 0), easing: "ease-out" },
      { transform: at(8, -6), offset: 0.16, easing: "cubic-bezier(0.2, 0.7, 0.5, 1)" },
      { transform: at(-32, 185), offset: 0.48, easing: "cubic-bezier(0.5, 0, 0.8, 0.5)" },
      { transform: at(12, 370), offset: 0.8, easing: "ease-out" },
      { transform: at(0, 360) },
    ],
    { duration: SOMERSAULT_MS },
  );
}

/**
 * Says hello with a flipper: after a somersault when somebody arrives, and
 * after the leap each time the screen changes. Typing a secret cuts it short.
 */
export function useGreeting({
  bodyRef,
  waveRef,
  side,
  covered,
  reduced,
}: {
  bodyRef: RefObject<HTMLDivElement | null>;
  waveRef: RefObject<HTMLDivElement | null>;
  side: PanelSide;
  covered: boolean;
  reduced: boolean;
}) {
  const firstSideRef = useRef(side);
  const enteredRef = useRef(false);
  const greetedRef = useRef<PanelSide | null>(null);

  useEffect(() => {
    const body = bodyRef.current;
    const wave = waveRef.current;
    if (!body || !wave || reduced) return;
    if (side !== firstSideRef.current || covered) enteredRef.current = true;
    if (covered) greetedRef.current = side;
    if (greetedRef.current === side) return;

    let cancelled = false;
    let request = 0;
    const startedAt = performance.now();
    const plunge = () => {
      if (!cancelled) body.dispatchEvent(new CustomEvent(PLUNGE_EVENT, { bubbles: true }));
    };

    const greet = async () => {
      const sheet = new window.Image();
      sheet.src = WAVE_SHEET[side];
      const loaded = await sheet.decode().then(
        () => true,
        () => false,
      );
      const entering = !enteredRef.current;
      const elapsed = performance.now() - startedAt;
      if (!loaded || elapsed > TOO_LATE_MS) return;
      await wait(Math.max(0, (entering ? ENTRY_DELAY_MS : LEAP_MS) - elapsed));
      if (cancelled) return;
      enteredRef.current = true;
      greetedRef.current = side;

      if (entering) {
        somersault(body, side);
        await wait(SOMERSAULT_MS * 0.2);
        plunge();
        await wait(SOMERSAULT_MS * 0.55);
        plunge();
        await wait(SOMERSAULT_MS * 0.25);
        if (cancelled) return;
      }

      const waveAt = performance.now();
      const tick = (now: number) => {
        const progress = Math.max(0, now - waveAt);
        const frame = waveFrame(progress);
        if (frame === 0) {
          delete body.dataset.waving;
        } else {
          showFrame(wave, frame - 1, WAVE_FRAMES);
          body.dataset.waving = "true";
        }
        if (progress < WAVE_MS) request = requestAnimationFrame(tick);
      };
      request = requestAnimationFrame(tick);
    };
    void greet();

    return () => {
      cancelled = true;
      cancelAnimationFrame(request);
      delete body.dataset.waving;
    };
  }, [bodyRef, waveRef, side, covered, reduced]);
}
