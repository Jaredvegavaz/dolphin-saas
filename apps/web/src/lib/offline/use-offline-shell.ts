"use client";

import { useEffect } from "react";
import { registerServiceWorker } from "./dexie-storage-adapter";

/** Lets this screen open again after a reload without internet. */
export function useOfflineShell(route: "/pos" | "/meseros" | "/cocina"): void {
  useEffect(() => {
    // While developing, saved files would hide the latest changes.
    if (process.env.NODE_ENV !== "production") return;
    void registerServiceWorker().then(async (registration) => {
      if (!registration) return;
      const { active } = await navigator.serviceWorker.ready;
      active?.postMessage({ type: "SAVE_SHELL", route });
    });
  }, [route]);
}
