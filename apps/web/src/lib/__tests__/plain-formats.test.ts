import { describe, expect, it } from "vitest";
import { formatPhone } from "../phone";
import { describeQuantity } from "../quantities";

describe("describeQuantity", () => {
  it("says big weights and volumes in kilos and liters", () => {
    expect(describeQuantity("12000.0000", "g")).toBe("12 kg");
    expect(describeQuantity(1250, "ml")).toBe("1.25 L");
    expect(describeQuantity(-1500, "g")).toBe("-1.5 kg");
  });

  it("leaves small amounts in their own unit", () => {
    expect(describeQuantity(350, "g")).toBe("350 g");
    expect(describeQuantity(0, "g")).toBe("0 g");
  });

  it("uses the plural of units written as words", () => {
    expect(describeQuantity(1, "pieza")).toBe("1 pieza");
    expect(describeQuantity(72, "pieza")).toBe("72 piezas");
    expect(describeQuantity(4, "porción")).toBe("4 porciones");
    expect(describeQuantity(2, "Caja 12pz")).toBe("2 Caja 12pz");
  });

  it("does not break without a unit or a number", () => {
    expect(describeQuantity(3)).toBe("3");
    expect(describeQuantity("", "g")).toBe("0 g");
    expect(describeQuantity("x", "g")).toBe("0");
  });
});

describe("formatPhone", () => {
  it("writes Mexican numbers without the country code", () => {
    expect(formatPhone("+525512345601")).toBe("55 1234 5601");
    expect(formatPhone("6641234567")).toBe("664 123 4567");
    expect(formatPhone("+52 55 5511 2233")).toBe("55 5511 2233");
  });

  it("keeps foreign numbers and empty values", () => {
    expect(formatPhone("+14155550100")).toBe("+14155550100");
    expect(formatPhone(null)).toBe("");
  });
});
