import {
  removeReadyAlertDeviceAction,
  saveReadyAlertDeviceAction,
} from "@/actions/ready-alerts";
import { registerServiceWorker } from "@/lib/offline/dexie-storage-adapter";

/** What this phone's browser can do, before asking the person for anything. */
export type AlertSupport = "available" | "needs-install" | "needs-update" | "unsupported";

export type AlertChoice = "on" | "off" | "later" | null;

const CHOICE_KEY = "dolphin_ready_alerts";
const SIGN_OUT_WAIT_MS = 3_000;

export function resolveAlertSupport(device: {
  userAgent: string;
  touchPoints: number;
  isInstalled: boolean;
  hasPush: boolean;
}): AlertSupport {
  if (device.hasPush) return "available";
  // An iPad says it is a Mac, but no Mac has a touch screen.
  const isApplePhone =
    /iPhone|iPad|iPod/.test(device.userAgent) ||
    (/Macintosh/.test(device.userAgent) && device.touchPoints > 1);
  if (!isApplePhone) return "unsupported";
  return device.isInstalled ? "needs-update" : "needs-install";
}

export function getAlertSupport(): AlertSupport {
  return resolveAlertSupport({
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    isInstalled: window.matchMedia("(display-mode: standalone)").matches,
    hasPush: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
  });
}

export function readAlertChoice(): AlertChoice {
  try {
    return window.localStorage.getItem(CHOICE_KEY) as AlertChoice;
  } catch {
    return null;
  }
}

export function saveAlertChoice(choice: Exclude<AlertChoice, null>): void {
  try {
    window.localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // Private windows: it is asked again next time.
  }
}

function decodeKey(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function encodeKey(value: ArrayBuffer | null): string {
  const binary = String.fromCharCode(...new Uint8Array(value ?? new ArrayBuffer(0)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (getAlertSupport() !== "available") return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Leaves this phone ringing for whoever is signed in. Safe to repeat. */
export async function connectAlerts(publicKey: string): Promise<{ ok: boolean; error?: string }> {
  if (!(await registerServiceWorker())) return { ok: false };
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription = await pushManager.getSubscription();
  if (subscription && encodeKey(subscription.options.applicationServerKey) !== publicKey) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(publicKey),
  });
  return saveReadyAlertDeviceAction({
    endpoint: subscription.endpoint,
    p256dh: encodeKey(subscription.getKey("p256dh")),
    auth: encodeKey(subscription.getKey("auth")),
  });
}

export async function getAlertEndpoint(): Promise<string | null> {
  return (await currentSubscription())?.endpoint ?? null;
}

export async function disconnectAlerts(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await removeReadyAlertDeviceAction({ endpoint: subscription.endpoint });
}

/** Whoever signs out stops being called. The next person to sign in here is connected again. */
export async function silenceAlertsBeforeSignOut(): Promise<void> {
  const forget = getAlertEndpoint()
    .then((endpoint) => (endpoint ? removeReadyAlertDeviceAction({ endpoint }) : null))
    .catch(() => null);
  await Promise.race([forget, new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT_MS))]);
}

/** Orders already picked up do not stay waiting on the lock screen. */
export async function clearPickedUpAlerts(readyOrderIds: readonly string[]): Promise<void> {
  if (getAlertSupport() !== "available") return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const waiting = new Set(readyOrderIds.map((id) => `ready-${id}`));
  const shown = (await registration?.getNotifications()) ?? [];
  for (const alert of shown) {
    const { shownAt = 0 } = (alert.data ?? {}) as { shownAt?: number };
    // One that just arrived can be newer than the list on the screen.
    const isFresh = Date.now() - shownAt < 15_000;
    if (alert.tag.startsWith("ready-") && !waiting.has(alert.tag) && !isFresh) alert.close();
  }
}
