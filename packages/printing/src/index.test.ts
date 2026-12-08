import { describe, expect, it } from "vitest";
import { PaperWidthSchema } from "./index";

describe("@dolphin/printing", () => {
  it("validates supported thermal paper widths", () => {
    expect(PaperWidthSchema.parse(80)).toBe(80);
  });
});
