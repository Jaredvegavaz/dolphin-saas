"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Keeps the chosen tab of a sideways-scrolling row in sight, for instance when a phone opens
 * the last section directly. Only the row moves, never the page.
 */
export function useRevealSelected<T extends HTMLElement>(selected: string): RefObject<T | null> {
  const rowRef = useRef<T>(null);
  useEffect(() => {
    const row = rowRef.current;
    const tab = row?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"]');
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    const rowBox = row.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    row.scrollLeft += tabBox.left - rowBox.left - (rowBox.width - tabBox.width) / 2;
  }, [selected]);
  return rowRef;
}
