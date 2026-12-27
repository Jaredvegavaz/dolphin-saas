import { describe, expect, it } from "vitest";
import {
  APP_NAV_GROUPS,
  APP_NAV_ITEMS,
  getMobilePrimaryNavItems,
  getVisibleAppNavGroups,
  resolveActiveNavId,
} from "@/components/shell/nav-items";

describe("main menu sections", () => {
  it("places every screen in exactly one section, except home", () => {
    const grouped = APP_NAV_GROUPS.flatMap((group) => [...group.itemIds]).sort();
    const screens = APP_NAV_ITEMS.map((item) => item.id)
      .filter((id) => id !== "dashboard")
      .sort();
    expect(grouped).toEqual(screens);
  });

  it("gives every screen its own icon", () => {
    const icons = new Set(APP_NAV_ITEMS.map((item) => item.icon));
    expect(icons.size).toBe(APP_NAV_ITEMS.length);
  });

  it("hides restricted screens from waiters and drops empty sections", () => {
    const ids = getVisibleAppNavGroups("waiter").flatMap((group) =>
      group.items.map((item) => item.id),
    );
    expect(ids).not.toContain("finance");
    for (const id of ["cash", "inventory", "customers", "staff"]) {
      expect(ids).not.toContain(id);
    }
    expect(ids).toContain("waiter");
    expect(getVisibleAppNavGroups("kitchen").map((group) => group.id)).toEqual([
      "screens",
    ]);
  });

  it("marks Personal as active on both staff screens", () => {
    expect(resolveActiveNavId("/app/equipo")).toBe("staff");
    expect(resolveActiveNavId("/app/asistencia")).toBe("staff");
    expect(resolveActiveNavId("/app/alineacion")).toBe("staff");
  });

  it("keeps kitchens and printers one tap away", () => {
    const owner = getVisibleAppNavGroups("owner");
    expect(owner.at(-1)?.items.map((item) => item.id)).toEqual([
      "finance",
      "customers",
      "settings",
    ]);
    expect(resolveActiveNavId("/app/cocinas", owner)).toBe("kitchens");
    expect(resolveActiveNavId("/app/impresoras", owner)).toBe("kitchens");

    const waiter = getVisibleAppNavGroups("waiter");
    expect(waiter.at(-1)?.items.map((item) => item.id)).toEqual([
      "menu",
      "purchasing",
      "printers",
    ]);
    expect(resolveActiveNavId("/app/impresoras", waiter)).toBe("printers");
  });

  it("keeps four direct links on phones", () => {
    expect(getMobilePrimaryNavItems("owner").map((item) => item.id)).toEqual([
      "dashboard",
      "pos",
      "tables",
      "orders",
    ]);
  });
});
