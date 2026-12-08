import { describe, expect, it } from "vitest";
import { cn } from "./index";

describe("@dolphin/ui", () => {
  it("merges Tailwind classes cleanly", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });
});
