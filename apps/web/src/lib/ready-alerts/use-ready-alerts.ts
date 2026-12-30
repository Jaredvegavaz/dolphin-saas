"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sendTestReadyAlertAction } from "@/actions/ready-alerts";
import { toast } from "@dolphin/ui";
import {
  clearPickedUpAlerts,
  connectAlerts,
  disconnectAlerts,
  getAlertEndpoint,
  getAlertSupport,
  readAlertChoice,
  saveAlertChoice,
  type AlertSupport,
} from "./device-alerts";

export type ReadyAlertStatus =
  | "hidden"
  | "off"
  | "on"
  | "blocked"
  | Exclude<AlertSupport, "available">;

export interface ReadyAlerts {
  status: ReadyAlertStatus;
  busy: boolean;
  /** Nobody has decided yet on this phone, so it is worth offering. */
  shouldOffer: boolean;
  turnOn: () => Promise<void>;
  turnOff: () => Promise<void>;
  postpone: () => void;
  test: () => Promise<void>;
}

/** Tells the server that the phone is still in use, without asking on every glance. */
const SYNC_EVERY_MS = 30 * 60_000;
const FAILED_TEXT = "No pudimos encender los avisos. Revisa tu internet e intenta otra vez.";

/** The bell of this phone. `publicKey` is null when the restaurant does not use alerts. */
export function useReadyAlerts({
  publicKey,
  personKey,
  readyOrderIds,
  onOpenReady,
}: {
  publicKey: string | null;
  /** Whoever is signed in: when it changes, the phone rings for the new person. */
  personKey: string;
  readyOrderIds: readonly string[];
  onOpenReady: () => void;
}): ReadyAlerts {
  const [status, setStatus] = useState<ReadyAlertStatus>("hidden");
  const [shouldOffer, setShouldOffer] = useState(false);
  const [busy, setBusy] = useState(false);
  const lastSyncRef = useRef(0);

  useEffect(() => {
    if (!publicKey) return;
    const check = async () => {
      const support = getAlertSupport();
      const choice = readAlertChoice();
      setShouldOffer(choice === null);
      if (support !== "available") return setStatus(support);
      if (Notification.permission === "denied") return setStatus("blocked");
      if (Notification.permission !== "granted" || choice !== "on") return setStatus("off");
      setStatus("on");
      lastSyncRef.current = Date.now();
      const res = await connectAlerts(publicKey);
      if (!res.ok) setStatus("off");
    };
    const run = () => {
      // Without internet it stays as it was, and is tried again on coming back to the screen.
      check().catch(() => {
        lastSyncRef.current = 0;
      });
    };
    run();
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastSyncRef.current >= SYNC_EVERY_MS) run();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [publicKey, personKey]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handleMessage = (event: MessageEvent<{ type?: string } | null>) => {
      if (event.data?.type === "OPEN_READY") onOpenReady();
    };
    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleMessage);
  }, [onOpenReady]);

  const waitingIds = readyOrderIds.join(",");
  useEffect(() => {
    void clearPickedUpAlerts(waitingIds ? waitingIds.split(",") : []).catch(() => undefined);
  }, [waitingIds]);

  const turnOn = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    try {
      // First thing after the tap: iPhone ignores the question if anything else goes before it.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "blocked" : "off");
        return;
      }
      const res = await connectAlerts(publicKey);
      if (!res.ok) {
        toast.error(res.error ?? FAILED_TEXT);
        return;
      }
      saveAlertChoice("on");
      setShouldOffer(false);
      lastSyncRef.current = Date.now();
      setStatus("on");
      toast.success("Avisos encendidos en este teléfono");
    } catch {
      toast.error(FAILED_TEXT);
    } finally {
      setBusy(false);
    }
  }, [publicKey]);

  const turnOff = useCallback(async () => {
    setBusy(true);
    saveAlertChoice("off");
    setStatus("off");
    // If the server does not hear about it, the phone already refuses the alerts.
    await disconnectAlerts().catch(() => undefined);
    setBusy(false);
  }, []);

  const postpone = useCallback(() => {
    saveAlertChoice("later");
    setShouldOffer(false);
  }, []);

  const test = useCallback(async () => {
    setBusy(true);
    try {
      const endpoint = await getAlertEndpoint();
      const res = endpoint ? await sendTestReadyAlertAction({ endpoint }) : null;
      if (res?.ok) toast.info("Bloquea tu teléfono: suena en 5 segundos");
      else toast.error(res?.error ?? FAILED_TEXT);
    } catch {
      toast.error("No pudimos mandar la prueba. Revisa tu internet.");
    } finally {
      setBusy(false);
    }
  }, []);

  return { status, busy, shouldOffer, turnOn, turnOff, postpone, test };
}
