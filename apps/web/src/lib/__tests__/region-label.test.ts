import { describe, expect, it } from "vitest";
import { describeCurrencyAndZone } from "@/lib/region-label";

describe("describeCurrencyAndZone", () => {
  it("names the currency and time zone in plain words", () => {
    expect(describeCurrencyAndZone("MXN", "America/Mexico_City")).toBe(
      "Pesos mexicanos, hora de Ciudad de México",
    );
    expect(describeCurrencyAndZone("USD", "America/Los_Angeles")).toBe(
      "USD, hora de Los Angeles",
    );
  });
});
