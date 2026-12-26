"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import Image from "next/image";
import { cn, useSpatialReducedMotion } from "@dolphin/ui";
import { useShyMascot } from "./shyness";
import { LEAP_MS, showFrame, stripStyle } from "./strip";
import type { PanelSide } from "./tide";
import { FLIPPER_FRAMES, FLIPPER_SHEET, useFlippers } from "./useFlippers";
import { WAVE_FRAMES, WAVE_SHEET, useGreeting } from "./useGreeting";
import styles from "./water.module.css";

const TURN_SHEET = "/mascota/delfin-giro.webp";
const TURN_FRAMES = 17;

/** Share of the turn already done: it happens only while in the air. */
function turnProgress(leap: number): number {
  const air = Math.min(1, Math.max(0, (leap - 0.2) / 0.55));
  return air * air * (3 - 2 * air);
}

/**
 * The Dolphin mascot. It always looks at the form: when the panel changes
 * sides it leaps and turns in the air, using frames of the same 3D model.
 * It greets whoever arrives, and again on each change of screen.
 * While somebody types a password or a PIN it covers its eyes.
 */
export function Mascot({ side, className }: { side: PanelSide; className?: string }) {
  const reduced = useSpatialReducedMotion();
  const bodyRef = useRef<HTMLDivElement>(null);
  const turnRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<HTMLDivElement>(null);
  const flippersRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLImageElement | null>(null);
  const lastSideRef = useRef(side);
  const frameRef = useRef(side === "left" ? 0 : TURN_FRAMES - 1);

  const { covered } = useShyMascot();
  useFlippers({ bodyRef, flippersRef, side, covered, reduced });
  useGreeting({ bodyRef, waveRef, side, covered, reduced });

  useEffect(() => {
    const sheet = new window.Image();
    sheet.src = TURN_SHEET;
    sheetRef.current = sheet;
  }, []);

  // Before paint, or the final pose would flash ahead of the leap.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const turn = turnRef.current;
    const target = side === "left" ? 0 : TURN_FRAMES - 1;
    if (!body || !turn || lastSideRef.current === side) return;
    lastSideRef.current = side;
    const from = frameRef.current;
    const sheet = sheetRef.current;
    if (reduced || !sheet?.complete || sheet.naturalWidth === 0) {
      frameRef.current = target;
      return;
    }

    const showTurn = (frame: number) => {
      frameRef.current = frame;
      showFrame(turn, Math.round(frame), TURN_FRAMES);
    };
    showTurn(from);
    body.dataset.turning = "true";

    // Nose up when leaving the water and nose down when falling back.
    const tilt = side === "right" ? -1 : 1;
    const leap = body.animate(
      [
        { transform: "translateY(0) rotate(0deg)", easing: "ease-out" },
        { transform: `translateY(5%) rotate(${tilt * 3}deg)`, offset: 0.14, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
        { transform: `translateY(-32%) rotate(${tilt * 14}deg)`, offset: 0.46, easing: "cubic-bezier(0.6, 0, 0.8, 0.4)" },
        { transform: `translateY(7%) rotate(${tilt * 7}deg)`, offset: 0.82, easing: "ease-out" },
        { transform: "translateY(0) rotate(0deg)" },
      ],
      { duration: LEAP_MS },
    );

    const startedAt = performance.now();
    let request = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / LEAP_MS);
      showTurn(from + (target - from) * turnProgress(progress));
      if (progress < 1) {
        request = requestAnimationFrame(tick);
      } else {
        delete body.dataset.turning;
      }
    };
    request = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(request);
      leap.cancel();
      delete body.dataset.turning;
    };
  }, [side, reduced]);

  return (
    <div className={cn(styles.leap, className)}>
      <div ref={bodyRef} className={styles.mascot}>
        {(["left", "right"] as const).map((panel) => (
          <Image
            key={panel}
            src={panel === "left" ? "/mascota/delfin-derecha.webp" : "/mascota/delfin-izquierda.webp"}
            alt=""
            width={900}
            height={691}
            loading="eager"
            data-resting={panel === side}
            className={styles.pose}
          />
        ))}
        <div ref={waveRef} className={styles.wave} style={stripStyle(WAVE_SHEET[side], WAVE_FRAMES)} />
        <div
          ref={flippersRef}
          className={styles.flippers}
          style={stripStyle(FLIPPER_SHEET[side], FLIPPER_FRAMES)}
        />
        <Image
          key={`covered-${side}`}
          src={side === "left" ? "/mascota/delfin-derecha-tapado.webp" : "/mascota/delfin-izquierda-tapado.webp"}
          alt=""
          width={900}
          height={691}
          loading="eager"
          className={styles.covered}
        />
        <div
          ref={turnRef}
          className={styles.turn}
          style={stripStyle(TURN_SHEET, TURN_FRAMES)}
        />
      </div>
    </div>
  );
}
