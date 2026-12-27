import { describe, expect, it } from "vitest";
import { appForPath, DOLPHIN_APPS, isDeviceUse } from "@/lib/apps";
import {
  parseDeviceMemory,
  routeAfterPin,
  serializeDeviceMemory,
  signInPathFor,
} from "@/lib/device";

describe("the four apps", () => {
  it("knows which icon each address belongs to", () => {
    expect(appForPath("/pos")).toBe("caja");
    expect(appForPath("/pos/entrar")).toBe("caja");
    expect(appForPath("/app/mesas/12")).toBe("dolphin");
    expect(appForPath("/apple")).toBeNull();
    expect(appForPath("/")).toBeNull();
  });

  it("does not let shared equipment be set up as the owner's app", () => {
    expect(isDeviceUse("caja")).toBe(true);
    expect(isDeviceUse("dolphin")).toBe(false);
  });

  it("signs in under each app's own address", () => {
    expect(signInPathFor(DOLPHIN_APPS.cocina.path)).toBe("/cocina/entrar");
  });
});

describe("what a device remembers", () => {
  it("survives being saved and read back", () => {
    for (const memory of [
      { slug: "casa-marea", use: null },
      { slug: "casa-marea", use: "cocina" as const },
    ]) {
      expect(parseDeviceMemory(serializeDeviceMemory(memory))).toEqual(memory);
    }
  });

  it("ignores values somebody edited by hand", () => {
    for (const raw of [undefined, "", "../admin", "Casa Marea", "casa.caja.x", "casa/pos"]) {
      expect(parseDeviceMemory(raw)).toBeNull();
    }
    expect(parseDeviceMemory("casa-marea.dolphin")).toEqual({ slug: "casa-marea", use: null });
  });
});

describe("where a PIN leads", () => {
  it("opens what the shared equipment is for", () => {
    expect(routeAfterPin("CASHIER", "caja")).toBe("/pos");
    expect(routeAfterPin("MANAGER", "meseros")).toBe("/meseros");
    expect(routeAfterPin("MANAGER", "cocina")).toBe("/cocina");
  });

  it("never sends someone to a screen their job cannot open", () => {
    expect(routeAfterPin("KITCHEN", "caja")).toBe("/cocina");
    expect(routeAfterPin("SUPERVISED", "cocina")).toBe("/meseros");
  });

  it("follows the person's job on a personal phone", () => {
    expect(routeAfterPin("SUPERVISED", null)).toBe("/meseros");
    expect(routeAfterPin("KITCHEN", null)).toBe("/cocina");
  });
});
