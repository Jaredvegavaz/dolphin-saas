"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@dolphin/ui";

/** Most screens arrive sooner than this, and a bar that only blinks would be noise. */
const SHOW_AFTER_MS = 200;
const GIVE_UP_MS = 15_000;

/** The path a click is about to open, or null when this screen stays or another tab opens. */
export function readNextPath(event: MouseEvent, currentPath: string): string | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return null;
  }
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement)) return null;
  if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const next = new URL(link.href, window.location.href);
  if (next.origin !== window.location.origin || next.pathname === currentPath) return null;
  return next.pathname;
}

/** With slow internet, a menu that does not react gets pressed three times. */
export function NavigationProgress() {
  const pathname = usePathname();
  const [startedFrom, setStartedFrom] = useState<string | null>(null);
  const isLoading = startedFrom === pathname;

  useEffect(() => {
    let showTimer: ReturnType<typeof setTimeout> | undefined;
    let giveUpTimer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(showTimer);
      clearTimeout(giveUpTimer);
    };
    const handleClick = (event: MouseEvent) => {
      if (!readNextPath(event, pathname)) return;
      stop();
      showTimer = setTimeout(() => setStartedFrom(pathname), SHOW_AFTER_MS);
      giveUpTimer = setTimeout(() => setStartedFrom(null), GIVE_UP_MS);
    };
    document.addEventListener("click", handleClick, true);
    return () => {
      stop();
      setStartedFrom(null);
      document.removeEventListener("click", handleClick, true);
    };
  }, [pathname]);

  return (
    <div
      role="progressbar"
      aria-label="Abriendo la pantalla"
      hidden={!isLoading}
      className="fixed inset-x-0 top-0 z-[60] h-1 overflow-hidden bg-[var(--accent-primary-soft)] print:hidden"
    >
      <div
        className={cn(
          "h-full w-1/3 bg-[var(--accent-primary)]",
          "animate-[nav-progress_1.1s_ease-in-out_infinite] motion-reduce:w-full motion-reduce:animate-none",
        )}
      />
    </div>
  );
}
