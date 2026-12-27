import { afterEach, describe, expect, it, vi } from "vitest";
import { isDemoAccessEnabled } from "@/lib/demo-auth";

function on(env: { NODE_ENV: string; VERCEL_ENV?: string; DEMO_DATABASE?: string }) {
  vi.stubEnv("NODE_ENV", env.NODE_ENV);
  vi.stubEnv("VERCEL_ENV", env.VERCEL_ENV ?? "");
  vi.stubEnv("DEMO_DATABASE", env.DEMO_DATABASE ?? "");
  return isDemoAccessEnabled();
}

describe("example accounts", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("never open on the official site, even with the demo mark", () => {
    expect(on({ NODE_ENV: "production" })).toBe(false);
    expect(on({ NODE_ENV: "production", DEMO_DATABASE: "1" })).toBe(false);
    expect(on({ NODE_ENV: "production", VERCEL_ENV: "production", DEMO_DATABASE: "1" })).toBe(
      false,
    );
  });

  it("open on a preview only when its database is a demo one", () => {
    expect(on({ NODE_ENV: "production", VERCEL_ENV: "preview" })).toBe(false);
    expect(on({ NODE_ENV: "production", VERCEL_ENV: "preview", DEMO_DATABASE: "1" })).toBe(true);
    expect(on({ NODE_ENV: "development" })).toBe(true);
  });
});
