import { beforeEach, describe, expect, it } from "vitest";
import { PIN_LIMIT, resetAttemptLimits, takeAttempt } from "../attempt-limit";
import { extractClientIp } from "../client-ip";

const START = 1_700_000_000_000;

describe("takeAttempt", () => {
  beforeEach(() => resetAttemptLimits());

  it("blocks after the maximum and opens again when the window passes", () => {
    for (let i = 0; i < PIN_LIMIT.max; i += 1) {
      expect(takeAttempt(PIN_LIMIT, "a", START + i).ok).toBe(true);
    }
    expect(takeAttempt(PIN_LIMIT, "a", START + 1_000)).toEqual({
      ok: false,
      error: "Demasiados intentos. Espera 5 minutos y vuelve a probar.",
    });
    expect(takeAttempt(PIN_LIMIT, "b", START + 1_000).ok).toBe(true);
    expect(takeAttempt(PIN_LIMIT, "a", START + PIN_LIMIT.windowMs + 1).ok).toBe(true);
  });

  it("does not count successes, and a success does not forgive earlier failures", () => {
    for (let i = 0; i < PIN_LIMIT.max - 1; i += 1) takeAttempt(PIN_LIMIT, "a", START);
    for (let i = 0; i < 5; i += 1) {
      const success = takeAttempt(PIN_LIMIT, "a", START + 1);
      expect(success.ok).toBe(true);
      if (success.ok) {
        success.refund();
        success.refund();
      }
    }
    expect(takeAttempt(PIN_LIMIT, "a", START + 2).ok).toBe(true);
    expect(takeAttempt(PIN_LIMIT, "a", START + 3).ok).toBe(false);
  });

  it("keeps the counters of each feature apart", () => {
    const one = { scope: "one", max: 1, windowMs: 1_000 };
    const two = { ...one, scope: "two" };
    expect(takeAttempt(one, "a", START).ok).toBe(true);
    expect(takeAttempt(two, "a", START).ok).toBe(true);
    expect(takeAttempt(one, "a", START).ok).toBe(false);
  });
});

describe("extractClientIp", () => {
  it("ignores the address the visitor writes in front of the real one", () => {
    expect(extractClientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe(
      "203.0.113.7",
    );
  });

  it("prefers the address given by Cloudflare and has a fallback", () => {
    const headers = new Headers({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "1.1.1.1" });
    expect(extractClientIp(headers)).toBe("203.0.113.9");
    expect(extractClientIp(new Headers())).toBe("unknown-ip");
  });
});
