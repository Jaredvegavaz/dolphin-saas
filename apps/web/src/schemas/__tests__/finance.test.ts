import {
  SAT_ACCOUNTS,
  buildExpenseEntry,
  buildPosShiftCloseEntries,
  computeCashFlowSummary,
  computePnlSummary,
  validateCfdi40Payload,
} from "@dolphin/domain";
import { describe, expect, it } from "vitest";
import {
  cancelCfdiSchema,
  fiscalConfigUpsertSchema,
  parsePesosToCents,
  postShiftToLedgerSchema,
  recordExpenseSchema,
  splitExpenseTotal,
  resolveFinanceDateRange,
  stampGlobalCfdiSchema,
} from "../finance";

describe("Finance date range resolution", () => {
  const anchor = new Date("2026-12-13T20:15:00.000Z");

  it("resolves today, 7d, 30d, and month bounds in America/Mexico_City", () => {
    const today = resolveFinanceDateRange("today", "America/Mexico_City", anchor);
    expect(today.startDateStr).toBe("2026-12-13");
    expect(today.endDateStr).toBe("2026-12-13");
    expect(today.start.toISOString()).toBe("2026-12-13T06:00:00.000Z");

    const sevenDays = resolveFinanceDateRange("7d", "America/Mexico_City", anchor);
    expect(sevenDays.startDateStr).toBe("2026-12-07");
    expect(sevenDays.endDateStr).toBe("2026-12-13");

    const thirtyDays = resolveFinanceDateRange("30d", "America/Mexico_City", anchor);
    expect(thirtyDays.startDateStr).toBe("2026-11-14");
    expect(thirtyDays.endDateStr).toBe("2026-12-13");

    const month = resolveFinanceDateRange("month", "America/Mexico_City", anchor);
    expect(month.startDateStr).toBe("2026-12-01");
    expect(month.endDateStr).toBe("2026-12-13");
  });

  it("handles late-UTC evening crossing day boundary in local time", () => {
    const lateUtc = new Date("2026-12-14T03:00:00.000Z");
    const today = resolveFinanceDateRange("today", "America/Mexico_City", lateUtc);
    expect(today.startDateStr).toBe("2026-12-13");
    expect(today.endDateStr).toBe("2026-12-13");
  });
});

describe("Expense validation & SAT double-entry integration", () => {
  it("parses pesos to integer cents cleanly", () => {
    expect(parsePesosToCents("$1,250.50")).toBe(125_050);
    expect(parsePesosToCents("89.5")).toBe(8_950);
    expect(parsePesosToCents("")).toBeNull();
    expect(parsePesosToCents("-10")).toBeNull();
    expect(parsePesosToCents("12.345")).toBeNull();
  });

  it("splits what was paid without losing a cent", () => {
    for (const total of [1, 99, 100, 12_345, 99_999]) {
      const { subtotalCents, ivaCents } = splitExpenseTotal(total, true);
      expect(subtotalCents + ivaCents).toBe(total);
    }
    expect(splitExpenseTotal(5_000, false)).toEqual({ subtotalCents: 5_000, ivaCents: 0 });
  });

  it("validates deductible expense and builds balanced SAT entry", () => {
    const parsed = recordExpenseSchema.parse({
      categoryAccountCode: "601.54.01",
      description: "  Detergente industrial y sanitizante  ",
      expenseDate: "2026-12-13",
      totalCents: 116_000,
      includeIva16: true,
      paidBy: "COMPANY_CASH_DRAWER",
      supplierName: "Proveedora Limpia",
      supplierRfc: " plm180512xy9 ",
      cfdiUuid: "8F4B2A10-6C7D-4E9A-B1F2-1234567890AB",
    });

    expect(parsed.supplierRfc).toBe("PLM180512XY9");
    expect(parsed.cfdiUuid).toBe("8f4b2a10-6c7d-4e9a-b1f2-1234567890ab");

    const { subtotalCents, ivaCents } = splitExpenseTotal(parsed.totalCents, parsed.includeIva16);
    expect(ivaCents).toBe(16_000);

    const entry = buildExpenseEntry({
      reference: "COMP/2026/0003",
      description: parsed.description,
      subtotalCents,
      ivaCents,
      isDeductible: true,
      expenseAccountCode: parsed.categoryAccountCode,
      paymentSource: "CASH_DRAWER",
    });

    expect(entry.totalDebitCents).toBe(116_000);
    expect(entry.totalCreditCents).toBe(116_000);

    const pnl = computePnlSummary(entry.lines);
    expect(pnl.opexCents).toBe(100_000);
    expect(pnl.deductibleOpexCents).toBe(100_000);

    const cashFlow = computeCashFlowSummary(entry.lines);
    expect(cashFlow.cashOutflowCents).toBe(116_000);
    expect(cashFlow.netCashFlowCents).toBe(-116_000);
  });

  it("rejects IVA on non-deductible 601.83.01, invalid RFC, and invalid UUID", () => {
    expect(
      recordExpenseSchema.safeParse({
        categoryAccountCode: "601.83.01",
        description: "Hielo de emergencia",
        expenseDate: "2026-12-13",
        totalCents: 20_000,
        includeIva16: true,
        paidBy: "EMPLOYEE_REIMBURSE",
      }).success,
    ).toBe(false);

    expect(
      recordExpenseSchema.safeParse({
        categoryAccountCode: "601.56.01",
        description: "Reparación horno",
        expenseDate: "2026-12-13",
        totalCents: 50_000,
        includeIva16: false,
        paidBy: "COMPANY_BANK",
        supplierRfc: "MAL-RFC",
      }).success,
    ).toBe(false);

    expect(
      recordExpenseSchema.safeParse({
        categoryAccountCode: "115.02.01",
        description: "Limón y cilantro",
        expenseDate: "2026-12-13",
        totalCents: 30_000,
        includeIva16: false,
        paidBy: "COMPANY_CASH_DRAWER",
        cfdiUuid: "not-a-uuid",
      }).success,
    ).toBe(false);
  });
});

describe("POS shift close accounting and CFDI 4.0 schemas", () => {
  it("validates shift close posting schema and computes balanced POS entries", () => {
    expect(postShiftToLedgerSchema.parse({}).sessionId).toBeUndefined();
    expect(postShiftToLedgerSchema.parse({ sessionId: " sess_1 " }).sessionId).toBe(
      "sess_1",
    );

    const res = buildPosShiftCloseEntries({
      shiftId: "sess_1",
      shiftCode: "POS/2026/002",
      netSalesCents: 100_000,
      ivaCents: 16_000,
      cashCollectedCents: 70_000,
      cardBankCollectedCents: 56_000,
      tipsCents: 10_000,
      expectedCashCents: 70_000,
      actualCashCents: 69_500,
    });

    expect(res.entries).toHaveLength(3);
    expect(res.summary.cashDiscrepancyCents).toBe(-500);

    const pnl = computePnlSummary(res.lines);
    expect(pnl.salesRevenueCents).toBe(100_000);
    expect(pnl.opexCents).toBe(500);
    expect(SAT_ACCOUNTS.CASH_SHORTAGE.code).toBe("601.84.02");
  });

  it("validates fiscal config and rejects generic RFCs for issuer", () => {
    const valid = fiscalConfigUpsertSchema.parse({
      rfc: " cma240101ab1 ",
      legalName: "Operadora Gastronómica Casa Marea S.A. de C.V.",
      regimenFiscal: "601",
      expeditionZip: "06700",
      pacProvider: "SANDBOX",
      defaultSerie: " a ",
    });

    expect(valid.rfc).toBe("CMA240101AB1");
    expect(valid.defaultSerie).toBe("A");

    expect(
      fiscalConfigUpsertSchema.safeParse({
        rfc: "XAXX010101000",
        legalName: "Público",
        regimenFiscal: "601",
        expeditionZip: "06700",
        pacProvider: "SANDBOX",
        defaultSerie: "A",
      }).success,
    ).toBe(false);

    expect(
      fiscalConfigUpsertSchema.safeParse({
        rfc: "CMA240101AB1",
        legalName: "Casa Marea",
        regimenFiscal: "999",
        expeditionZip: "0670",
        pacProvider: "SANDBOX",
        defaultSerie: "A",
      }).success,
    ).toBe(false);
  });

  it("validates global CFDI stamping & cancellation rules including Annex 20", () => {
    const stampInput = stampGlobalCfdiSchema.parse({
      periodicidad: "04",
      meses: "12",
      anio: 2026,
    });
    expect(stampInput.periodicidad).toBe("04");

    const validation = validateCfdi40Payload({
      version: "4.0",
      serie: "A",
      folio: "1",
      tipoDeComprobante: "I",
      lugarExpedicion: "06700",
      exportacion: "01",
      metodoPago: "PUE",
      formaPago: "01",
      emisor: {
        rfc: "CMA240101AB1",
        nombre: "Operadora Gastronómica Casa Marea S.A. de C.V.",
        regimenFiscal: "601",
      },
      receptor: {
        rfc: "XAXX010101000",
        nombre: "PUBLICO EN GENERAL",
        domicilioFiscalReceptor: "06700",
        regimenFiscalReceptor: "616",
        usoCfdi: "S01",
      },
      informacionGlobal: {
        periodicidad: stampInput.periodicidad,
        meses: stampInput.meses,
        anio: stampInput.anio,
      },
      conceptos: [
        {
          claveProdServ: "01010101",
          noIdentificacion: "CM001",
          cantidad: 1,
          claveUnidad: "ACT",
          descripcion: "Venta",
          valorUnitarioCents: 51_724,
          importeCents: 51_724,
          descuentoCents: 0,
          objetoImp: "02",
          impuestos: [
            {
              impuesto: "002",
              tipoFactor: "Tasa",
              rateBps: 1600,
              baseCents: 51_724,
              importeCents: 8_276,
            },
          ],
        },
      ],
      subtotalCents: 51_724,
      descuentoCents: 0,
      totalImpuestosTrasladadosCents: 8_276,
      totalCents: 60_000,
    });
    expect(validation.isValid).toBe(true);

    expect(
      cancelCfdiSchema.safeParse({
        cfdiId: "cfdi_1",
        motive: "01",
      }).success,
    ).toBe(false);

    expect(
      cancelCfdiSchema.safeParse({
        cfdiId: "cfdi_1",
        motive: "01",
        replacementUuid: "8f4b2a10-6c7d-4e9a-b1f2-1234567890ab",
      }).success,
    ).toBe(true);

    expect(
      cancelCfdiSchema.safeParse({
        cfdiId: "cfdi_1",
        motive: "02",
      }).success,
    ).toBe(true);
  });
});
