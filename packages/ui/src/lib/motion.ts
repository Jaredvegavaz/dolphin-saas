"use client";

import { useReducedMotion } from "motion/react";
import type { Transition } from "motion/react";

/** Locked Spatial Reef + Aero spring physics from DESIGN.md. */
export const SPATIAL_SPRING: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 32,
};

/** Critically damped UI spring (zero overshoot) for sheets, panels, and indicators. */
export const SPATIAL_CRITICALLY_DAMPED: Transition = {
  type: "spring",
  duration: 0.35,
  bounce: 0,
};

/** Momentum-driven spring for flick/drag gestures. */
export const SPATIAL_BOUNCE_SPRING: Transition = {
  type: "spring",
  duration: 0.4,
  bounce: 0.2,
};

/** Gentle opacity crossfade fallback when prefers-reduced-motion is active. */
export const SPATIAL_REDUCED_TRANSITION: Transition = {
  duration: 0.16,
  ease: [0.23, 1, 0.32, 1],
};

/** Returns true when the user requests reduced motion. */
export function useSpatialReducedMotion(): boolean {
  return Boolean(useReducedMotion());
}
