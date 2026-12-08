import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LocaleSchema } from "./index";

describe("@dolphin/i18n", () => {
  it("defaults to es-MX locale", () => {
    expect(LocaleSchema.parse(DEFAULT_LOCALE)).toBe("es-MX");
  });
});
