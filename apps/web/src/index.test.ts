import { describe, expect, it } from "vitest";
import { formatSmokeLabel } from "./index";

describe("@dolphin/web", () => {
  it("consumes workspace packages cleanly", () => {
    expect(formatSmokeLabel(100)).toBe("100");
  });
});
