import type { EmployeePosRole } from "@dolphin/db";
import { DOLPHIN_APPS, isDeviceUse, type DeviceUse } from "./apps";
import { getDefaultRouteForPosRole } from "./staff-session";

/** What this browser remembers after the session ends. It grants nothing: people still sign in. */
export interface DeviceMemory {
  /** Restaurant whose PIN screen opens here. */
  slug: string;
  /** Set only on shared equipment, from Ajustes. */
  use: DeviceUse | null;
}

export const DEVICE_COOKIE_NAME = "dolphin-device";
/** Browsers keep a cookie 400 days at most; every PIN sign-in renews it. */
export const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

const DEVICE_COOKIE_PATTERN = /^([a-z0-9]+(?:-[a-z0-9]+)*)(?:\.([a-z]+))?$/;

export function serializeDeviceMemory({ slug, use }: DeviceMemory): string {
  return use ? `${slug}.${use}` : slug;
}

export function parseDeviceMemory(raw: string | undefined): DeviceMemory | null {
  const match = raw ? DEVICE_COOKIE_PATTERN.exec(raw) : null;
  if (!match?.[1]) return null;
  return { slug: match[1], use: isDeviceUse(match[2]) ? match[2] : null };
}

/** Sign-in address inside each app, so an installed icon never leaves its own window. */
export function signInPathFor(appPath: string): string {
  return `${appPath}/entrar`;
}

/** Shared equipment opens what it is for; on a personal phone the person's job decides. */
export function routeAfterPin(posRole: EmployeePosRole, use: DeviceUse | null): string {
  if (use === "cocina" && (posRole === "KITCHEN" || posRole === "MANAGER")) {
    return DOLPHIN_APPS.cocina.path;
  }
  if ((use === "caja" || use === "meseros") && posRole !== "KITCHEN") {
    return DOLPHIN_APPS[use].path;
  }
  return getDefaultRouteForPosRole(posRole);
}
