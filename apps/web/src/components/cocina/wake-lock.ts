import { useSyncExternalStore } from "react";

function subscribeNever(): () => void {
  return () => undefined;
}

export function getWakeLockSupport(): boolean {
  return "wakeLock" in navigator;
}

function getServerWakeLockSupport(): boolean {
  return false;
}

/** False while rendering on the server, so the first client render matches it. */
export function useWakeLockSupported(): boolean {
  return useSyncExternalStore(subscribeNever, getWakeLockSupport, getServerWakeLockSupport);
}
