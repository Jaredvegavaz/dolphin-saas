"use client";

import { useEffect } from "react";
import { reportActionFailure } from "@/lib/action-failure";

/** A button that got no answer must not look as if nobody had touched it. */
export function ActionFailureNotices() {
  useEffect(() => {
    const handleRejection = (event: PromiseRejectionEvent) => reportActionFailure(event.reason);
    window.addEventListener("unhandledrejection", handleRejection);
    return () => window.removeEventListener("unhandledrejection", handleRejection);
  }, []);
  return null;
}
