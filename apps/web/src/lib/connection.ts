"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether Dolphin answers. A device joined to the Wi-Fi says it is online even when the
 * restaurant has no internet, so the server is asked instead of trusting `navigator.onLine`.
 */
const PROBE_TIMEOUT_MS = 4_000;
const RETRY_MS = 5_000;

let isOnline = true;
let probe: Promise<boolean> | null = null;
let retryTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function setOnline(next: boolean): void {
  if (!next && !retryTimer) retryTimer = setInterval(() => void checkConnection(), RETRY_MS);
  if (next && retryTimer) {
    clearInterval(retryTimer);
    retryTimer = null;
  }
  if (next === isOnline) return;
  isOnline = next;
  for (const listener of listeners) listener();
}

/** Call it when a request fails: tells a lost connection apart from any other problem. */
export function checkConnection(): Promise<boolean> {
  probe ??= fetch("/api/health", {
    cache: "no-store",
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  })
    .then((response) => response.ok)
    .catch(() => false)
    .then((answers) => {
      probe = null;
      setOnline(answers);
      return answers;
    });
  return probe;
}

const handleOffline = () => setOnline(false);
const handleOnline = () => void checkConnection();

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    if (!navigator.onLine) queueMicrotask(handleOffline);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("offline", handleOffline);
    window.removeEventListener("online", handleOnline);
  };
}

export function useConnection(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isOnline,
    () => true,
  );
}

/** Without internet a request can hang for minutes; the person needs an answer much sooner. */
export function withTimeout<T>(request: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    request.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
