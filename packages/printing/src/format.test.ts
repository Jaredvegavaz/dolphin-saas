import { describe, expect, it } from "vitest";
import {
  PaperWidthSchema,
  THERMAL_WIDTHS,
  resolveColumnWidth,
  sanitizeText,
  alignLeft,
  alignRight,
  alignCenter,
  divider,
  wrapText,
  formatKeyValueLine,
  formatMxnCents,
  formatTicketDateTime,
} from "./format";

describe("printing format utilities", () => {
  it("resolves 58mm (32-col) and 80mm (48-col) paper sizes", () => {
    expect(PaperWidthSchema.parse(58)).toBe(58);
    expect(PaperWidthSchema.parse(80)).toBe(80);
    expect(THERMAL_WIDTHS["58mm"]).toBe(32);
    expect(THERMAL_WIDTHS["80mm"]).toBe(48);
    expect(resolveColumnWidth(58)).toBe(32);
    expect(resolveColumnWidth("80mm")).toBe(48);
  });

  it("sanitizes Spanish accents, eñes, combining diacritics, and non-ASCII bytes", () => {
    expect(sanitizeText("Tacos al Pastor con Jalapeño, Piña y Limón")).toBe(
      "Tacos al Pastor con Jalapeno, Pina y Limon"
    );
    expect(sanitizeText("ÁÉÍÓÚÜ Ñ ¿¡")).toBe("AEIOUU N ?!");
    expect(sanitizeText("Cafe\u0301 \u2603")).toBe("Cafe  ");
    expect(sanitizeText("Taco \u{1F32E}")).toBe("Taco  ");
    expect(sanitizeText(null)).toBe("");
  });

  it("aligns, divides, wraps, and formats key-value lines within exact widths", () => {
    expect(alignLeft("HOLA", 8)).toBe("HOLA    ");
    expect(alignLeft("DEMASIADO LARGO", 5)).toBe("DEMAS");
    expect(alignRight("10.00", 8)).toBe("   10.00");
    expect(alignRight("MUY LARGO", 4)).toBe("MUY ");
    expect(alignCenter("TACOS", 9)).toBe("  TACOS  ");
    expect(alignCenter("TACOS", 3)).toBe("TAC");
    expect(divider("=", 10)).toBe("==========");
    expect(divider("", 4)).toBe("----");

    expect(wrapText("", 10)).toEqual([]);
    const wrapped = wrapText("Supercalifragilistico con queso", 10);
    expect(wrapped.every((l) => l.length <= 10)).toBe(true);

    const kvShort = formatKeyValueLine("Subtotal", "$150.00", 32);
    expect(kvShort).toHaveLength(32);
    expect(kvShort).toBe("Subtotal                 $150.00");

    const kvLong = formatKeyValueLine("Hamburguesa Doble Especial con Queso y Tocino", "$180.00", 32);
    for (const line of kvLong.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(32);
    }

    const kvHugeVal = formatKeyValueLine("Total", "$1,000,000,000,000.00", 18);
    expect(kvHugeVal.split("\n")).toHaveLength(2);
  });

  it("formats MXN cents and Mexico City ticket timestamps deterministically", () => {
    expect(formatMxnCents(18500)).toBe("$185.00");
    expect(formatMxnCents(-500)).toBe("-$5.00");
    expect(formatMxnCents(250, true)).toBe("+$2.50");

    const dt = formatTicketDateTime("2026-10-15T01:30:00.000Z", "America/Mexico_City");
    expect(dt.time).toBe("19:30");
    expect(dt.date).toBe("14/10/2026");
  });
});
