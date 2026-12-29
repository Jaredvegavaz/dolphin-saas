import { describe, expect, it } from "vitest";
import {
  brandInitials,
  socialAccount,
  toBrandColor,
  whatsappDigits,
  whatsappUrl,
} from "../brand";
import { finishSlug, toSlug } from "../slug";

describe("restaurant page brand", () => {
  it("uses initials while there is no logo", () => {
    expect(brandInitials("Casa Marea")).toBe("CM");
    expect(brandInitials("Tacos de la Esquina")).toBe("TE");
    expect(brandInitials("Ñam")).toBe("Ñ");
    expect(brandInitials("El 7")).toBe("E7");
  });

  it("falls back to the default colour", () => {
    expect(toBrandColor("vino")).toBe("vino");
    expect(toBrandColor("#ff0000")).toBe("jade");
    expect(toBrandColor(null)).toBe("jade");
  });

  it("understands accounts written in any way", () => {
    expect(socialAccount("@casamarea", "instagram.com")).toBe("casamarea");
    expect(socialAccount("https://www.instagram.com/casa.marea/?hl=es", "instagram.com")).toBe("casa.marea");
    expect(socialAccount("m.facebook.com/CasaMarea", "facebook.com")).toBe("CasaMarea");
    expect(socialAccount("  casamarea ", "facebook.com")).toBe("casamarea");
  });

  it("keeps the ten digits of a Mexican number", () => {
    expect(whatsappDigits("55 1234 5678")).toBe("5512345678");
    expect(whatsappDigits("+52 55 1234 5678")).toBe("5512345678");
    expect(whatsappDigits("+52 1 55 1234 5678")).toBe("5512345678");
    expect(whatsappDigits("5212345678")).toBe("5212345678");
    expect(whatsappUrl("5512345678")).toBe("https://wa.me/525512345678");
  });

  it("writes the link as an address", () => {
    expect(toSlug("Tacos El Güero ")).toBe("tacos-el-guero-");
    expect(finishSlug("Tacos El Güero ")).toBe("tacos-el-guero");
    expect(finishSlug("¡¡Ñandú & Co!!")).toBe("nandu-co");
    expect(finishSlug("---")).toBe("");
  });
});
