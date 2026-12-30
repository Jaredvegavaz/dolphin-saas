import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reportActionFailure = vi.hoisted(() => vi.fn());
vi.mock("@/lib/action-failure", () => ({ reportActionFailure }));

import { handleOutdatedScreen } from "../realtime/outdated-screen";

describe("handleOutdatedScreen", () => {
  const reload = vi.fn();
  const error = new Error("old screen");

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-30T12:00:00Z") });
    const saved = new Map<string, string>();
    vi.stubGlobal("window", {
      location: { reload },
      sessionStorage: {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => saved.set(key, value),
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("opens the new version once, and asks the person if that did not help", () => {
    handleOutdatedScreen(error, true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reportActionFailure).not.toHaveBeenCalled();

    vi.advanceTimersByTime(60_000);
    handleOutdatedScreen(error, true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reportActionFailure).toHaveBeenCalledWith(error);

    vi.advanceTimersByTime(10 * 60_000);
    handleOutdatedScreen(error, true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("never reloads a screen where someone may be taking an order", () => {
    handleOutdatedScreen(error, false);
    expect(reload).not.toHaveBeenCalled();
    expect(reportActionFailure).toHaveBeenCalledWith(error);
  });
});
