import { describe, expect, it } from "vitest";
import { classifyFailure } from "../action-failure";

describe("classifyFailure", () => {
  it("tells a request without answer from what Next and the browser do on their own", () => {
    expect(classifyFailure(new TypeError("Failed to fetch"))).toBe("request");
    expect(classifyFailure(new DOMException("too slow", "TimeoutError"))).toBe("request");
    expect(classifyFailure(new DOMException("play() was interrupted", "AbortError"))).toBe("ignore");
    expect(
      classifyFailure(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/app" })),
    ).toBe("ignore");
    expect(classifyFailure(Object.assign(new Error("server"), { digest: "123456" }))).toBe("request");
    expect(classifyFailure(undefined)).toBe("request");
  });

  it("asks to reload when the screen is older than the server", () => {
    const chunk = Object.assign(new Error("Loading chunk 12 failed"), { name: "ChunkLoadError" });
    expect(classifyFailure(chunk)).toBe("new-version");
  });
});
