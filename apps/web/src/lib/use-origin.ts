"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** The site's address. Empty while rendering on the server, so the first client render matches. */
export function useOrigin(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => "",
  );
}
