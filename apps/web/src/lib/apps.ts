import type { Metadata, Viewport } from "next";
import type { DolphinApp } from "@dolphin/ui";

/** Shared devices are set up for one of these; "dolphin" is the owner's own app. */
export type DeviceUse = Exclude<DolphinApp, "dolphin">;

export interface DolphinAppInfo {
  name: string;
  path: "/app" | "/pos" | "/meseros" | "/cocina";
  manifest: string;
}

/** One software, four icons: each one opens its own screen and can be installed on its own. */
export const DOLPHIN_APPS: Record<DolphinApp, DolphinAppInfo> = {
  dolphin: { name: "Dolphin", path: "/app", manifest: "/manifest.json" },
  caja: { name: "Caja", path: "/pos", manifest: "/manifest-caja.json" },
  meseros: { name: "Meseros", path: "/meseros", manifest: "/manifest-meseros.json" },
  cocina: { name: "Cocina", path: "/cocina", manifest: "/manifest-cocina.json" },
};

/** Browser colour behind the clock and the address bar; it cannot read the CSS tokens. */
const CANVAS_COLOR = { light: "#F5F7F6", dark: "#0E1513" } as const;

export function isDeviceUse(value: unknown): value is DeviceUse {
  return value === "caja" || value === "meseros" || value === "cocina";
}

/** Which of the four icons a screen belongs to. */
export function appForPath(pathname: string): DolphinApp | null {
  const match = Object.entries(DOLPHIN_APPS).find(
    ([, app]) => pathname === app.path || pathname.startsWith(`${app.path}/`),
  );
  return (match?.[0] as DolphinApp | undefined) ?? null;
}

/** Name, manifest and icons a screen shows when it is pinned or installed. */
export function appIdentity(
  app: DolphinApp,
): Pick<Metadata, "manifest" | "icons" | "appleWebApp" | "applicationName"> {
  const { name, manifest } = DOLPHIN_APPS[app];
  const fullName = app === "dolphin" ? name : `Dolphin ${name}`;
  return {
    applicationName: fullName,
    manifest,
    icons: {
      icon: [{ url: `/marca/${app}-192.png`, sizes: "192x192", type: "image/png" }],
      apple: [{ url: `/marca/${app}-180.png`, sizes: "180x180", type: "image/png" }],
    },
    appleWebApp: {
      capable: true,
      title: name,
      statusBarStyle: app === "cocina" ? "black-translucent" : "default",
    },
  };
}

export function appViewport(app: DolphinApp): Viewport {
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: app === "cocina" ? CANVAS_COLOR.dark : CANVAS_COLOR.light,
  };
}
