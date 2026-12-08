import { describe, expect, it } from "vitest";
import {
  MX_TAX_PRESETS,
  computeOrderTaxes,
  resolveFiscalPositionTaxes,
  type FiscalPosition,
  type TaxDefinition,
} from "./index";

describe("taxes domain module (Mexico tax engine)", () => {
  const taxCatalog = new Map<string, TaxDefinition>(
    Object.values(MX_TAX_PRESETS).map((t) => [t.id, t])
  );

  it("extracts IVA 16% from tax-included menu prices cleanly", () => {
    const result = computeOrderTaxes([
      {
        lineId: "l1",
        unitPriceCents: 11600, // $116.00 incl. IVA
        qty: 1,
        taxes: [MX_TAX_PRESETS.IVA_16_INCL],
      },
    ]);

    expect(result.amountSubtotalCents).toBe(10000);
    expect(result.amountTaxCents).toBe(1600);
    expect(result.amountTotalCents).toBe(11600);
    expect(result.taxGroups[0]?.taxCents).toBe(1600);
  });

  it("computes price-excluded IVA 16% and IVA 8% Frontera", () => {
    const iva16 = computeOrderTaxes([
      {
        lineId: "l1",
        unitPriceCents: 10000,
        qty: 2,
        taxes: [MX_TAX_PRESETS.IVA_16_EXCL],
      },
    ]);
    expect(iva16.amountSubtotalCents).toBe(20000);
    expect(iva16.amountTaxCents).toBe(3200);
    expect(iva16.amountTotalCents).toBe(23200);

    const iva8 = computeOrderTaxes([
      {
        lineId: "l1",
        unitPriceCents: 10000,
        qty: 1,
        taxes: [MX_TAX_PRESETS.IVA_8_FRONTERA_EXCL],
      },
    ]);
    expect(iva8.amountSubtotalCents).toBe(10000);
    expect(iva8.amountTaxCents).toBe(800);
    expect(iva8.amountTotalCents).toBe(10800);
  });

  it("handles IVA 0% and Exempt items distinctly with 0 tax", () => {
    const result = computeOrderTaxes([
      {
        lineId: "l1",
        unitPriceCents: 5000,
        qty: 1,
        taxes: [MX_TAX_PRESETS.IVA_0],
      },
      {
        lineId: "l2",
        unitPriceCents: 3000,
        qty: 1,
        taxes: [MX_TAX_PRESETS.EXEMPT],
      },
    ]);

    expect(result.amountTaxCents).toBe(0);
    expect(result.amountSubtotalCents).toBe(8000);
    expect(result.amountTotalCents).toBe(8000);
    expect(result.taxGroups.find((g) => g.taxId === MX_TAX_PRESETS.EXEMPT.id)?.isExempt).toBe(true);
    expect(result.taxGroups.find((g) => g.taxId === MX_TAX_PRESETS.IVA_0.id)?.isExempt).toBe(false);
  });

  it("computes cascading IEPS (includeBaseAmount) before IVA (isBaseAffected) for priceInclude and priceExclude", () => {
    // Base $100 -> IEPS 8% = $8 -> IVA 16% on $108 = $17.28 -> Total = $125.28 (12528 cents)
    const incl = computeOrderTaxes([
      {
        lineId: "drink-incl",
        unitPriceCents: 12528,
        qty: 1,
        taxes: [MX_TAX_PRESETS.IVA_16_INCL, MX_TAX_PRESETS.IEPS_8_INCL], // out of sequence order on purpose
      },
    ]);

    expect(incl.amountSubtotalCents).toBe(10000);
    expect(incl.amountTotalCents).toBe(12528);
    expect(incl.amountTaxCents).toBe(2528);
    expect(incl.taxGroups[0]?.taxId).toBe(MX_TAX_PRESETS.IEPS_8_INCL.id);
    expect(incl.taxGroups[0]?.taxCents).toBe(800);
    expect(incl.taxGroups[1]?.taxId).toBe(MX_TAX_PRESETS.IVA_16_INCL.id);
    expect(incl.taxGroups[1]?.taxCents).toBe(1728);

    // Same math price-excluded with IEPS 26.5% + IVA 16%
    const ieps265Excl: TaxDefinition = {
      ...MX_TAX_PRESETS.IEPS_265_INCL,
      priceInclude: false,
    };
    const excl = computeOrderTaxes([
      {
        lineId: "alc-excl",
        unitPriceCents: 10000,
        qty: 1,
        taxes: [ieps265Excl, MX_TAX_PRESETS.IVA_16_EXCL],
      },
    ]);
    // IEPS = 2650, IVA = 16% of 12650 = 2024 -> Total = 14674
    expect(excl.amountSubtotalCents).toBe(10000);
    expect(excl.taxGroups[0]?.taxCents).toBe(2650);
    expect(excl.taxGroups[1]?.taxCents).toBe(2024);
    expect(excl.amountTotalCents).toBe(14674);
  });

  it("supports FIXED cascading IEPS plus PERCENT IVA", () => {
    const fixedIeps: TaxDefinition = {
      id: "ieps_fixed_200",
      name: "IEPS Fijo $2",
      taxCategory: "IEPS",
      amountType: "FIXED",
      rateBps: 0,
      fixedCents: 200,
      priceInclude: true,
      includeBaseAmount: true,
      isBaseAffected: false,
      sequence: 10,
      isExempt: false,
    };
    // Base 1000 + IEPS 200 = 1200 -> IVA 16% of 1200 = 192 -> Total = 1392
    const res = computeOrderTaxes([
      {
        lineId: "l1",
        unitPriceCents: 1392,
        qty: 1,
        taxes: [fixedIeps, MX_TAX_PRESETS.IVA_16_INCL],
      },
    ]);
    expect(res.amountSubtotalCents).toBe(1000);
    expect(res.taxGroups[0]?.taxCents).toBe(200);
    expect(res.taxGroups[1]?.taxCents).toBe(192);
    expect(res.amountTotalCents).toBe(1392);
  });

  it("applies round_globally across lines and reconciles 1-centavo diff on final line totals", () => {
    // 3 lines of $1.00 (100 cents) with IVA 16% included:
    // per line base = 86.20689 -> rounded per line = 86 (3 * 86 = 258)
    // global tax = 41.3793 -> rounded = 41, global base = 300 - 41 = 259 -> +1 cent reconciled on last line!
    const res = computeOrderTaxes([
      { lineId: "a", unitPriceCents: 100, qty: 1, taxes: [MX_TAX_PRESETS.IVA_16_INCL] },
      { lineId: "b", unitPriceCents: 100, qty: 1, taxes: [MX_TAX_PRESETS.IVA_16_INCL] },
      { lineId: "c", unitPriceCents: 100, qty: 1, taxes: [MX_TAX_PRESETS.IVA_16_INCL] },
    ]);

    expect(res.amountTotalCents).toBe(300);
    expect(res.amountTaxCents).toBe(41);
    expect(res.amountSubtotalCents).toBe(259);
    expect(res.lines.reduce((s, l) => s + l.subtotalExclCents, 0)).toBe(259);
    expect(res.lines.reduce((s, l) => s + l.subtotalInclCents, 0)).toBe(300);
    expect(res.lines[2]?.subtotalExclCents).toBe(87);
  });

  it("handles line discounts, fractional quantities, and negative refund lines", () => {
    const discounted = computeOrderTaxes([
      {
        lineId: "d1",
        unitPriceCents: 10000,
        qty: "1.5",
        discountBps: 2000, // 20% off -> 15000 * 0.8 = 12000
        taxes: [MX_TAX_PRESETS.IVA_16_INCL],
      },
    ]);
    expect(discounted.amountTotalCents).toBe(12000);
    expect(discounted.amountSubtotalCents + discounted.amountTaxCents).toBe(12000);

    const refund = computeOrderTaxes([
      {
        lineId: "r1",
        unitPriceCents: 11600,
        qty: -1,
        taxes: [MX_TAX_PRESETS.IVA_16_INCL],
      },
    ]);
    expect(refund.amountTotalCents).toBe(-11600);
    expect(refund.amountTaxCents).toBe(-1600);
    expect(refund.amountSubtotalCents).toBe(-10000);
  });

  it("remaps taxes via FiscalPosition (Zona Fronteriza 8% and Takeout Exempt)", () => {
    const borderFp: FiscalPosition = {
      id: "fp_border",
      name: "Región Fronteriza 8%",
      maps: [
        {
          sourceTaxId: MX_TAX_PRESETS.IVA_16_INCL.id,
          destTaxId: MX_TAX_PRESETS.IVA_8_FRONTERA_INCL.id,
        },
      ],
    };

    // Keep sticker price $116.00 constant
    const fixedSticker = resolveFiscalPositionTaxes({
      taxes: [MX_TAX_PRESETS.IVA_16_INCL],
      fiscalPosition: borderFp,
      taxCatalog,
      unitPriceCents: 11600,
      preserveIncludedPrice: true,
    });
    expect(fixedSticker.effectiveTaxes[0]?.rateBps).toBe(800);
    expect(fixedSticker.adjustedUnitPriceCents).toBe(11600);

    // Adjust sticker price preserving net base ($100 -> $108)
    const adjustedSticker = resolveFiscalPositionTaxes({
      taxes: [MX_TAX_PRESETS.IVA_16_INCL],
      fiscalPosition: borderFp,
      taxCatalog,
      unitPriceCents: 11600,
      preserveIncludedPrice: false,
    });
    expect(adjustedSticker.adjustedUnitPriceCents).toBe(10800);

    // Exempt mapping (destTaxId: null)
    const exemptFp: FiscalPosition = {
      id: "fp_exempt",
      name: "Exportación Exento",
      maps: [{ sourceTaxId: MX_TAX_PRESETS.IVA_16_INCL.id, destTaxId: null }],
    };
    const exemptRes = resolveFiscalPositionTaxes({
      taxes: [MX_TAX_PRESETS.IVA_16_INCL],
      fiscalPosition: exemptFp,
      taxCatalog,
      unitPriceCents: 11600,
      preserveIncludedPrice: false,
    });
    expect(exemptRes.effectiveTaxes).toEqual([]);
    expect(exemptRes.adjustedUnitPriceCents).toBe(10000);
  });

  it("allocates service fees proportionally across active tax groups", () => {
    const res = computeOrderTaxes(
      [
        { lineId: "food", unitPriceCents: 10000, qty: 1, taxes: [MX_TAX_PRESETS.IVA_0] },
        { lineId: "drink", unitPriceCents: 11600, qty: 1, taxes: [MX_TAX_PRESETS.IVA_16_INCL] },
      ],
      { serviceFee: { amountCents: 2000, priceInclude: true } }
    );

    expect(res.amountTotalCents).toBe(23600);
    expect(res.amountSubtotalCents + res.amountTaxCents).toBe(res.amountTotalCents);
    // Half of $20 service fee ($10) allocated to IVA 16% bucket -> 1600 + 138 = 1738
    const iva16Group = res.taxGroups.find((g) => g.taxId === MX_TAX_PRESETS.IVA_16_INCL.id);
    expect(iva16Group?.taxCents).toBe(1738);
  });

  it("handles empty orders cleanly and throws on invalid fiscal tax or discount", () => {
    expect(computeOrderTaxes([])).toEqual({
      lines: [],
      taxGroups: [],
      amountSubtotalCents: 0,
      amountTaxCents: 0,
      amountTotalCents: 0,
    });
    expect(computeOrderTaxes([], { serviceFee: { amountCents: 1500 } }).amountTotalCents).toBe(
      1500
    );

    expect(() =>
      resolveFiscalPositionTaxes({
        taxes: [MX_TAX_PRESETS.IVA_16_INCL],
        fiscalPosition: {
          id: "bad",
          name: "Bad",
          maps: [{ sourceTaxId: MX_TAX_PRESETS.IVA_16_INCL.id, destTaxId: "missing_tax" }],
        },
        taxCatalog,
        unitPriceCents: 1000,
      })
    ).toThrow();
  });
});
