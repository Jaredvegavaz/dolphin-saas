import { describe, expect, it } from "vitest";
import {
  createSandboxPacAdapter,
  validateCfdi40Payload,
} from "@dolphin/domain";
import {
  evaluateSelfInvoiceTokenEligibility,
  verifyPinTimingSafe,
} from "../../actions/self-invoice-guards";
import {
  buildSelfInvoiceCfdiPayload,
  serializeSafeOrderPreview,
  type OrderForCfdi,
} from "../../actions/self-invoice-helpers";
import {
  claimSelfInvoiceSchema,
  fiscalReceiverSchema,
  lookupSelfInvoiceSchema,
  parseTotalPesosToCents,
} from "../self-invoice";

describe("Self-invoice pesos parser and Zod schemas", () => {
  it("parses MXN pesos inputs strictly into positive integer cents", () => {
    expect(parseTotalPesosToCents("690")).toBe(69000);
    expect(parseTotalPesosToCents("690.00")).toBe(69000);
    expect(parseTotalPesosToCents("$1,250.5")).toBe(125050);
    expect(parseTotalPesosToCents("0")).toBeNull();
    expect(parseTotalPesosToCents("-100.00")).toBeNull();
    expect(parseTotalPesosToCents("100.123")).toBeNull();
    expect(parseTotalPesosToCents("abc")).toBeNull();
  });

  it("validates and normalizes lookupSelfInvoiceSchema", () => {
    const valid = lookupSelfInvoiceSchema.safeParse({
      ticketCode: " cm001 ",
      pinCode: "4829",
      totalPesos: "$690.00",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.ticketCode).toBe("CM001");
      expect(valid.data.pinCode).toBe("4829");
    }

    const badPin = lookupSelfInvoiceSchema.safeParse({
      ticketCode: "CM001",
      pinCode: "12a4",
      totalPesos: "690.00",
    });
    expect(badPin.success).toBe(false);
  });

  it("validates Mexican fiscal receiver data and rejects generic XAXX010101000", () => {
    const validMoral = fiscalReceiverSchema.safeParse({
      rfc: " cma240101ab1 ",
      legalName: "Operadora Casa Marea",
      fiscalZip: "06700",
      regimenFiscal: "601",
      usoCfdi: "G03",
      emailForCfdi: "Facturas@CasaMarea.MX ",
    });
    expect(validMoral.success).toBe(true);
    if (validMoral.success) {
      expect(validMoral.data.rfc).toBe("CMA240101AB1");
      expect(validMoral.data.legalName).toBe("OPERADORA CASA MAREA");
      expect(validMoral.data.emailForCfdi).toBe("facturas@casamarea.mx");
    }

    const genericRfc = fiscalReceiverSchema.safeParse({
      rfc: "XAXX010101000",
      legalName: "PUBLICO EN GENERAL",
      fiscalZip: "06700",
      regimenFiscal: "616",
      usoCfdi: "S01",
      emailForCfdi: "cliente@ejemplo.mx",
    });
    expect(genericRfc.success).toBe(false);

    const badZip = claimSelfInvoiceSchema.safeParse({
      ticketCode: "CM001",
      pinCode: "4829",
      totalPesos: "690.00",
      rfc: "GODE561231GR8",
      legalName: "GABRIEL ORTIZ",
      fiscalZip: "0670",
      regimenFiscal: "612",
      usoCfdi: "G03",
      emailForCfdi: "gabriel@ejemplo.mx",
    });
    expect(badZip.success).toBe(false);
  });
});

describe("Self-invoice anti-brute-force and anti-double-invoicing guards", () => {
  const futureDate = new Date("2026-12-30T23:59:59.000Z");
  const now = new Date("2026-12-12T12:00:00.000Z");

  it("compares ticket PINs in constant time", () => {
    expect(verifyPinTimingSafe("4829", "4829")).toBe(true);
    expect(verifyPinTimingSafe("4820", "4829")).toBe(false);
    expect(verifyPinTimingSafe("48290", "4829")).toBe(false);
    expect(verifyPinTimingSafe("", "4829")).toBe(false);
  });

  it("blocks missing tokens, wrong PINs, and wrong totals with uniform error", () => {
    const missing = evaluateSelfInvoiceTokenEligibility({
      tokenExists: false,
      inputPin: "4829",
      storedPin: null,
      inputTotalCents: 69000,
      storedTotalCents: null,
      expiresAt: null,
      claimedCfdiId: null,
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: null,
      now,
    });
    expect(missing).toMatchObject({
      eligible: false,
      reason: "INVALID_CREDENTIALS",
    });

    const wrongTotal = evaluateSelfInvoiceTokenEligibility({
      tokenExists: true,
      inputPin: "4829",
      storedPin: "4829",
      inputTotalCents: 68900,
      storedTotalCents: 69000,
      expiresAt: futureDate,
      claimedCfdiId: null,
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: "PAID",
      now,
    });
    expect(wrongTotal).toMatchObject({
      eligible: false,
      reason: "INVALID_CREDENTIALS",
    });

    const wrongPin = evaluateSelfInvoiceTokenEligibility({
      tokenExists: true,
      inputPin: "9999",
      storedPin: "4829",
      inputTotalCents: 69000,
      storedTotalCents: 69000,
      expiresAt: futureDate,
      claimedCfdiId: null,
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: "PAID",
      now,
    });
    expect(wrongPin).toMatchObject({
      eligible: false,
      reason: "INVALID_CREDENTIALS",
    });
  });

  it("blocks already claimed tokens, global-invoiced orders, expired tokens, and cancelled orders", () => {
    const claimed = evaluateSelfInvoiceTokenEligibility({
      tokenExists: true,
      inputPin: "4829",
      storedPin: "4829",
      inputTotalCents: 69000,
      storedTotalCents: 69000,
      expiresAt: futureDate,
      claimedCfdiId: "cfdi_123",
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: "PAID",
      now,
    });
    expect(claimed).toMatchObject({
      eligible: false,
      reason: "ALREADY_CLAIMED",
    });

    const globalIncluded = evaluateSelfInvoiceTokenEligibility({
      tokenExists: true,
      inputPin: "4829",
      storedPin: "4829",
      inputTotalCents: 69000,
      storedTotalCents: 69000,
      expiresAt: futureDate,
      claimedCfdiId: null,
      activeGlobalInvoiceId: "cfdi_global_1",
      activeOrderCfdiId: null,
      orderState: "PAID",
      now,
    });
    expect(globalIncluded).toMatchObject({
      eligible: false,
      reason: "INCLUDED_IN_GLOBAL",
    });

    const expired = evaluateSelfInvoiceTokenEligibility({
      tokenExists: true,
      inputPin: "4829",
      storedPin: "4829",
      inputTotalCents: 69000,
      storedTotalCents: 69000,
      expiresAt: new Date("2026-12-12T11:59:59.000Z"),
      claimedCfdiId: null,
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: "PAID",
      now,
    });
    expect(expired).toMatchObject({ eligible: false, reason: "EXPIRED" });

    const cancelled = evaluateSelfInvoiceTokenEligibility({
      tokenExists: true,
      inputPin: "4829",
      storedPin: "4829",
      inputTotalCents: 69000,
      storedTotalCents: 69000,
      expiresAt: futureDate,
      claimedCfdiId: null,
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: "CANCELLED",
      now,
    });
    expect(cancelled).toMatchObject({
      eligible: false,
      reason: "ORDER_NOT_ELIGIBLE",
    });

    const eligible = evaluateSelfInvoiceTokenEligibility({
      tokenExists: true,
      inputPin: "4829",
      storedPin: "4829",
      inputTotalCents: 69000,
      storedTotalCents: 69000,
      expiresAt: futureDate,
      claimedCfdiId: null,
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: "PAID",
      now,
    });
    expect(eligible).toEqual({ eligible: true });
  });
});

describe("Self-invoice CFDI 4.0 payload builder and sandbox stamping", () => {
  const sampleOrder: OrderForCfdi = {
    ticketCode: "CM001",
    orderNumber: "RN-2026-0001",
    organizationName: "Casa Marea",
    branchName: "Casa Marea Roma Norte",
    paidAt: new Date("2026-12-10T19:30:00.000Z"),
    createdAt: new Date("2026-12-10T18:45:00.000Z"),
    expiresAt: new Date("2027-01-10T00:00:00.000Z"),
    subtotalExclCents: 51724,
    taxCents: 8276,
    tipCents: 9000,
    roundingDiffCents: 0,
    totalCents: 69000,
    formaPagoCode: "04",
    lines: [
      {
        productNameSnapshot: "Tacos Gobernador (3 pzas)",
        qty: 2,
        unitPriceCents: 23500,
        subtotalExclCents: 40517,
        taxCents: 6483,
        subtotalInclCents: 47000,
        kdsItemStatus: "DELIVERED",
        taxSnapshotJson: [{ code: "IVA_16", rateBps: 1600, amountCents: 6483 }],
        satClaveProdServ: "90101501",
        satClaveUnidad: "E48",
      },
      {
        productNameSnapshot: "Agua de Horchata Artesanal",
        qty: 2,
        unitPriceCents: 6500,
        subtotalExclCents: 11207,
        taxCents: 1793,
        subtotalInclCents: 13000,
        kdsItemStatus: "DELIVERED",
        taxSnapshotJson: [{ code: "IVA_16", rateBps: 1600, amountCents: 1793 }],
        satClaveProdServ: "90101501",
        satClaveUnidad: "E48",
      },
    ],
  };

  it("produces safe order preview without internal secrets and builds valid Annex 20 CFDI 4.0", async () => {
    const preview = serializeSafeOrderPreview(sampleOrder);
    expect(preview.branchName).toBe("Casa Marea Roma Norte");
    expect(preview.totalCents).toBe(69000);
    expect(preview.items).toHaveLength(2);

    const payload = buildSelfInvoiceCfdiPayload({
      emitter: {
        rfc: "CMA240101AB1",
        legalName: "Operadora Gastronómica Casa Marea S.A. de C.V.",
        regimenFiscal: "601",
        expeditionZip: "06700",
        serie: "A",
        folio: "42",
      },
      order: sampleOrder,
      receiver: {
        rfc: "GODE561231GR8",
        legalName: "GABRIEL ORTIZ DELGADO",
        fiscalZip: "06140",
        regimenFiscal: "612",
        usoCfdi: "G03",
        emailForCfdi: "gabriel@ejemplo.mx",
      },
      fechaIso: "2026-12-12T18:00:00",
    });

    expect(payload.conceptos).toHaveLength(3);
    expect(payload.conceptos[2]?.descripcion).toBe("Propina por servicio");
    expect(payload.conceptos[2]?.objetoImp).toBe("01");
    expect(payload.subtotalCents).toBe(60724);
    expect(payload.totalImpuestosTrasladadosCents).toBe(8276);
    expect(payload.totalCents).toBe(69000);

    const validation = validateCfdi40Payload(payload);
    expect(validation).toEqual({ isValid: true, errors: [] });

    const pac = createSandboxPacAdapter({
      fixedTimestamp: "2026-12-12T18:00:00.000Z",
    });
    const stamped = await pac.stamp({
      cfdiPayload: payload,
      idempotencyKey: "test-self-invoice-1",
    });
    expect(stamped.status).toBe("STAMPED");
    expect(stamped.uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(stamped.xmlContent).toContain("<tfd:TimbreFiscalDigital");
    expect(stamped.xmlContent).toContain(stamped.uuid);
  });
});
