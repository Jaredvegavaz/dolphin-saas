import { describe, expect, it } from "vitest";
import { describeDays } from "@/components/hr/format";
import { formatPhone } from "../phone";
import { describeQuantity, getPricingUnit } from "../quantities";
import { joinFacts } from "../text";

describe("describeQuantity", () => {
  it("says big weights and volumes in kilos and liters", () => {
    expect(describeQuantity("12000.0000", "g")).toBe("12 kg");
    expect(describeQuantity(1250, "ml")).toBe("1.25 L");
    expect(describeQuantity(-1500, "g")).toBe("-1.5 kg");
  });

  it("leaves small amounts in their own unit", () => {
    expect(describeQuantity(350, "g")).toBe("350 g");
  });

  it("says that nothing is left in kilos and liters", () => {
    expect(describeQuantity(0, "g")).toBe("0 kg");
    expect(describeQuantity(0, "ml")).toBe("0 L");
  });

  it("says less than a kilo or a liter in grams and millilitres", () => {
    expect(describeQuantity("0.35", "kg")).toBe("350 g");
    expect(describeQuantity(0.5, "L")).toBe("500 ml");
    expect(describeQuantity(0, "kg")).toBe("0 kg");
  });

  it("uses the plural of units written as words", () => {
    expect(describeQuantity(1, "pieza")).toBe("1 pieza");
    expect(describeQuantity(72, "pieza")).toBe("72 piezas");
    expect(describeQuantity(4, "porción")).toBe("4 porciones");
    expect(describeQuantity(2, "Caja 12pz")).toBe("2 Caja 12pz");
  });

  it("does not break without a unit or a number", () => {
    expect(describeQuantity(3)).toBe("3");
    expect(describeQuantity("", "g")).toBe("0 kg");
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

describe("getPricingUnit", () => {
  it("prices grams by the kilo and leaves the rest", () => {
    expect(getPricingUnit("g")).toEqual({ unit: "kg", factor: 1000 });
    expect(getPricingUnit("pieza")).toEqual({ unit: "pieza", factor: 1 });
  });
});

describe("describeDays", () => {
  it("says days in a row as a range", () => {
    expect(describeDays([1, 2, 3, 4, 5, 6])).toBe("lunes a sábado");
    expect(describeDays([5, 6, 0])).toBe("viernes a domingo");
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe("todos los días");
  });

  it("lists the days that are apart", () => {
    expect(describeDays([1, 3, 5])).toBe("lun, mié, vie");
    expect(describeDays([6, 0])).toBe("sáb, dom");
    expect(describeDays([])).toBe("");
  });
});

describe("joinFacts", () => {
  it("joins what there is and starts with a capital letter", () => {
    expect(joinFacts(["llega el 24 de diciembre", null, "folio OC-1"])).toBe(
      "Llega el 24 de diciembre, folio OC-1",
    );
    expect(joinFacts([])).toBe("");
  });
});
