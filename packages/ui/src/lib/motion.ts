"use client";

import { useReducedMotion } from "motion/react";
import type { Transition } from "motion/react";

/** Restrained critically damped spring physics. */
export const SPATIAL_SPRING: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 42,
};

/** Critically damped UI spring (zero overshoot) for sheets, panels, and indicators. */
export const SPATIAL_CRITICALLY_DAMPED: Transition = {
  type: "spring",
  duration: 0.3,
  bounce: 0,
};

/** Restrained single ease-out transition (zero bounce) for gesture and indicator updates. */
export const SPATIAL_BOUNCE_SPRING: Transition = {
  duration: 0.22,
  ease: [0.23, 1, 0.32, 1],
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
