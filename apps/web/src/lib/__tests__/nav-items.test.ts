import { describe, expect, it } from "vitest";
import {
  APP_NAV_ITEMS,
  getMainMenu,
  getPhoneMenu,
  getRegisterMenu,
  getVisibleAppNavItems,
  resolveActiveNavId,
  type AppNavItemConfig,
  type NavAccess,
} from "@/components/shell/nav-items";
import { RESTAURANT_FEATURES } from "@/lib/restaurant-features";

const ids = (items: readonly AppNavItemConfig[]) => items.map((item) => item.id);
const as = (
  memberRole: NavAccess["memberRole"],
  hiddenFeatures: NavAccess["hiddenFeatures"] = [],
): NavAccess => ({ memberRole, hiddenFeatures });

describe("main menu", () => {
  it("gives every screen its own icon", () => {
    expect(new Set(APP_NAV_ITEMS.map((item) => item.icon)).size).toBe(APP_NAV_ITEMS.length);
  });

  it("keeps the owner's menu short: selling, the day, the restaurant and settings", () => {
    const menu = getMainMenu(as("owner"));
    expect(menu.sell?.id).toBe("pos");
    expect(ids(menu.daily)).toEqual(["dashboard", "orders", "tables", "cash"]);
    expect(ids(menu.manage)).toEqual(["menu", "inventory", "staff", "customers", "finance"]);
    expect(ids(menu.workScreens)).toEqual(["waiter", "kds"]);
    expect(menu.settings?.id).toBe("settings");
  });

  it("never offers a screen that would refuse the person", () => {
    expect(ids(getMainMenu(as("manager")).manage)).not.toContain("finance");
    expect(ids(getVisibleAppNavItems(as("waiter")))).toEqual(["waiter"]);
    expect(ids(getVisibleAppNavItems(as("kitchen")))).toEqual(["kds"]);
  });

  it("opens the owner's day from the summary, only for whoever sees the finances", () => {
    const sees = (role: NavAccess["memberRole"]) =>
      ids(getVisibleAppNavItems(as(role, RESTAURANT_FEATURES))).includes("ownerDay");
    expect([sees("owner"), sees("admin")]).toEqual([true, true]);
    expect([sees("manager"), sees("cashier"), sees("waiter")]).toEqual([false, false, false]);
    expect(resolveActiveNavId("/app/mi-dia")).toBe("dashboard");
  });

  it("leaves out the parts of Dolphin the restaurant does not use", () => {
    const menu = getMainMenu(as("owner", RESTAURANT_FEATURES));
    expect(ids(menu.daily)).toEqual(["dashboard", "orders", "cash"]);
    expect(ids(menu.manage)).toEqual(["menu", "staff"]);
    expect(ids(menu.workScreens)).toEqual(["kds"]);
  });
});

describe("register tabs", () => {
  it("gives the cashier four tabs and puts the rest away", () => {
    const { tabs, more } = getRegisterMenu(as("cashier"));
    expect(ids(tabs)).toEqual(["pos", "orders", "tables", "cash"]);
    expect(ids(more)).toEqual(["customers", "inventory", "printers"]);
  });

  it("drops Mesas in a restaurant without tables", () => {
    expect(ids(getRegisterMenu(as("cashier", ["tables"])).tabs)).toEqual(["pos", "orders", "cash"]);
  });
});

describe("phone menu", () => {
  it("keeps four direct links and the rest under Más, without repeating any", () => {
    const { bar, more } = getPhoneMenu(as("owner"));
    expect(ids(bar)).toEqual(["dashboard", "pos", "orders", "tables"]);
    expect(ids(more)).toEqual([
      "cash",
      "menu",
      "inventory",
      "staff",
      "customers",
      "finance",
      "settings",
    ]);
  });

  it("fills the spot of Mesas when there are none", () => {
    expect(ids(getPhoneMenu(as("owner", ["tables"])).bar)).toEqual([
      "dashboard",
      "pos",
      "orders",
      "cash",
    ]);
  });
});

describe("active menu entry", () => {
  it.each([
    ["/app", "dashboard"],
    ["/app/equipo", "staff"],
    ["/app/asistencia", "staff"],
    ["/app/alineacion", "staff"],
    ["/app/compras", "inventory"],
    ["/app/cocinas", "settings"],
    ["/app/impresoras", "settings"],
    ["/app/configuracion/ticket", "settings"],
  ])("marks %s as %s", (pathname, id) => {
    expect(resolveActiveNavId(pathname)).toBe(id);
  });
});
