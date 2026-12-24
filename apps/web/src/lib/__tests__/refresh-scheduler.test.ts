import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRefreshScheduler } from "../realtime/refresh-scheduler";

describe("createRefreshScheduler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("joins a burst of changes into one refresh", async () => {
    const refresh = vi.fn(async () => undefined);
    const scheduler = createRefreshScheduler(refresh, 200);
    for (let i = 0; i < 10; i += 1) scheduler.request();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once more when something changes during a refresh", async () => {
    const pending: Array<() => void> = [];
    const refresh = vi.fn(() => new Promise<void>((resolve) => pending.push(resolve)));
    const scheduler = createRefreshScheduler(refresh, 200);
    scheduler.request();
    await vi.advanceTimersByTimeAsync(200);
    scheduler.request();
    scheduler.request();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    pending[0]?.();
    await vi.advanceTimersByTimeAsync(200);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("keeps working after a failed refresh and stops when asked", async () => {
    const refresh = vi.fn(async () => {
      throw new Error("sin red");
    });
    const scheduler = createRefreshScheduler(refresh, 200);
    scheduler.request();
    await vi.advanceTimersByTimeAsync(200);
    scheduler.request();
    await vi.advanceTimersByTimeAsync(200);
    expect(refresh).toHaveBeenCalledTimes(2);
    scheduler.request();
    scheduler.stop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
