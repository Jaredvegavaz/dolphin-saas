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
      "operation",
    ]);
  });

  it("shows the owner's day only to owners and admins", () => {
    const sees = (role: "owner" | "admin" | "manager" | "cashier" | "waiter") =>
      getVisibleAppNavGroups(role).some((g) => g.items.some((item) => item.id === "ownerDay"));
    expect([sees("owner"), sees("admin")]).toEqual([true, true]);
    expect([sees("manager"), sees("cashier"), sees("waiter")]).toEqual([false, false, false]);
  });

  it("marks Personal as active on both staff screens", () => {
    expect(resolveActiveNavId("/app/equipo")).toBe("staff");
    expect(resolveActiveNavId("/app/asistencia")).toBe("staff");
    expect(resolveActiveNavId("/app/alineacion")).toBe("staff");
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
