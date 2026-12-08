import { describe, expect, it } from "vitest";
import { CentsSchema, toDecimal } from "./index";

describe("@dolphin/domain", () => {
  it("validates integer cents and constructs Decimal values", () => {
    expect(CentsSchema.parse(1500)).toBe(1500);
    expect(toDecimal("1.25").plus("0.75").toFixed(2)).toBe("2.00");
  });
});
