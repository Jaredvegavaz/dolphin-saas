"use client";

import { useEffect, useRef, type RefObject } from "react";

/** A screen that replaces a long list opens at its beginning, not where the list was. */
export function useStartAtTop<T extends HTMLElement>(): RefObject<T | null> {
  const topRef = useRef<T>(null);
  useEffect(() => {
    if ((topRef.current?.getBoundingClientRect().top ?? 0) < 0) topRef.current?.scrollIntoView();
  }, []);
  return topRef;
}
