"use client";

import { useEffect, useRef } from "react";
import { classifyFailure } from "@/lib/action-failure";
import { checkConnection } from "@/lib/connection";
import { handleOutdatedScreen } from "./outdated-screen";
import { createRefreshScheduler } from "./refresh-scheduler";

/** Only in case a notice is lost: the normal refresh comes from the server. */
const SAFETY_REFRESH_MS = 60_000;
/** Without a live connection the screen goes back to asking. */
const DISCONNECTED_REFRESH_MS = 5_000;
const RECONNECT_MS = 5_000;

/**
 * Runs `refresh` on connecting, when the server announces a change and when the person returns to
 * the screen. `refresh` must be stable.
 */
export function useLiveRefresh(
  topic: "orders" | "print",
  refresh: () => Promise<unknown>,
  {
    enabled = true,
    keepInBackground = false,
    reloadWhenOutdated = false,
  }: {
    enabled?: boolean;
    /** Stays connected in a hidden tab, for screens that make a sound or print. */
    keepInBackground?: boolean;
    /** For screens nobody is typing in: a new version of Dolphin opens by itself. */
    reloadWhenOutdated?: boolean;
  } = {},
): void {
  const lastRefreshRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let connected = false;

    const scheduler = createRefreshScheduler(async () => {
      if (!navigator.onLine) return;
      lastRefreshRef.current = Date.now();
      try {
        await refresh();
      } catch (error) {
        // Anything else is tried again; an old screen would keep failing until it is reloaded.
        if (classifyFailure(error) === "new-version") handleOutdatedScreen(error, reloadWhenOutdated);
      }
    });
    lastRefreshRef.current = Date.now();

    const isWatching = () => keepInBackground || document.visibilityState === "visible";

    function disconnect() {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      source?.close();
      source = null;
      connected = false;
    }

    function connect() {
      if (source || !isWatching() || typeof EventSource === "undefined") return;
      const next = new EventSource(`/api/realtime/events?topics=${topic}`);
      source = next;
      next.addEventListener("ready", () => {
        connected = true;
        // Changes made before connecting were not announced to this screen.
        scheduler.request();
      });
      next.addEventListener("change", () => scheduler.request());
      next.addEventListener("down", () => {
        connected = false;
      });
      next.addEventListener("renew", () => {
        if (source !== next) return;
        disconnect();
        connect();
      });
      next.onerror = () => {
        if (source !== next) return;
        void checkConnection();
        disconnect();
        reconnectTimer = setTimeout(connect, RECONNECT_MS);
      };
    }

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        scheduler.request();
        connect();
      } else if (!keepInBackground) {
        disconnect();
      }
    };
    const handleOnline = () => {
      scheduler.request();
      disconnect();
      connect();
    };

    connect();
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", handleOnline);
    const safetyTimer = setInterval(() => {
      if (!isWatching()) return;
      const maxAge = connected ? SAFETY_REFRESH_MS : DISCONNECTED_REFRESH_MS;
      if (Date.now() - lastRefreshRef.current >= maxAge) scheduler.request();
    }, 5_000);

    return () => {
      disconnect();
      scheduler.stop();
      clearInterval(safetyTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
    };
  }, [enabled, keepInBackground, refresh, reloadWhenOutdated, topic]);
}
