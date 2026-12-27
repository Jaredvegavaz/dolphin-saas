"use client";

import { useEffect, useRef, useState } from "react";

/** Scale factor (<= 1) that makes a canvas of `canvasWidth` fit the width of the observed element. */
export function useFitScale(canvasWidth: number, minScale: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (available: number) => {
      if (available <= 0) return;
      setScale(Math.max(minScale, Math.min(1, available / canvasWidth)));
    };
    update(el.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [canvasWidth, minScale]);

  return { ref, scale };
}
