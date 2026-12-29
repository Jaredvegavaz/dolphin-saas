"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";
import { toast } from "@dolphin/ui";
import { checkConnection } from "./connection";

/** One id: several failures at once are one problem for the person looking at the screen. */
const FAILURE_TOAST_ID = "action-failure";

/** For forms that show the problem inside: the request may have arrived, so check before repeating. */
export const NO_ANSWER_TEXT = "No hubo respuesta. Revisa si se guardó antes de repetirlo.";

export type FailureKind = "ignore" | "new-version" | "request";

/** Next uses errors to redirect, and the browser rejects things nobody asked for (a sound, a copy). */
export function classifyFailure(error: unknown): FailureKind {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "TimeoutError" ? "request" : "ignore";
  }
  if (typeof error === "object" && error !== null && "digest" in error) {
    if (String(error.digest).startsWith("NEXT_")) return "ignore";
  }
  // The screen was open before the last update, so the server no longer knows its buttons.
  if (unstable_isUnrecognizedActionError(error)) return "new-version";
  if (error instanceof Error && error.name === "ChunkLoadError") return "new-version";
  return "request";
}

/**
 * Tells the person that what they just did did not get an answer. The request may have arrived
 * before the connection dropped, so it never claims that nothing was saved.
 */
export function reportActionFailure(error: unknown): void {
  const kind = classifyFailure(error);
  if (kind === "ignore") return;
  if (kind === "new-version") {
    toast.warning("Hay una versión nueva de Dolphin", {
      id: FAILURE_TOAST_ID,
      description: "Recarga esta pantalla para seguir.",
      duration: Infinity,
      action: { label: "Recargar", onClick: () => window.location.reload() },
    });
    return;
  }
  void checkConnection().then((answers) => {
    if (answers) {
      toast.error("No se pudo hacer", {
        id: FAILURE_TOAST_ID,
        description: "Intenta otra vez.",
      });
      return;
    }
    toast.error("Se fue el internet", {
      id: FAILURE_TOAST_ID,
      description: "Cuando vuelva, revisa si se guardó antes de repetirlo.",
    });
  });
}
