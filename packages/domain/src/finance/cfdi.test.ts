import { describe, expect, it } from "vitest";
import {
  CfdiValidationError,
  buildFacturamaCfdiPayload,
  createSandboxPacAdapter,
  validateCfdi40Payload,
  validateMxRfc,
  type Cfdi40Payload,
} from "../index";

function createBaseCfdi(overrides?: Partial<Cfdi40Payload>): Cfdi40Payload {
  return {
    version: "4.0",
    serie: "A",
    folio: "1042",
    fecha: "2026-12-10T14:30:00",
    tipoDeComprobante: "I",
    moneda: "MXN",
    lugarExpedicion: "06600",
    exportacion: "01",
    metodoPago: "PUE",
    formaPago: "04",
    emisor: {
      rfc: "DOLF240101AB1",
      nombre: "DOLPHIN RESTAURANTES SA DE CV",
      regimenFiscal: "601",
    },
    receptor: {
      rfc: "GODE561231GR8",
      nombre: "ERNESTO GOMEZ DIAZ",
      domicilioFiscalReceptor: "44100",
      regimenFiscalReceptor: "612",
      usoCfdi: "G03",
    },
    conceptos: [
      {
        claveProdServ: "90101501",
        cantidad: 1,
        claveUnidad: "E48",
        unidad: "Servicio",
        descripcion: "Consumo de alimentos y bebidas",
        valorUnitarioCents: 100000,
        importeCents: 100000,
        descuentoCents: 0,
        objetoImp: "02",
        impuestos: [
          {
            impuesto: "002",
            tipoFactor: "Tasa",
            rateBps: 1600,
            baseCents: 100000,
            importeCents: 16000,
          },
        ],
      },
    ],
    subtotalCents: 100000,
    descuentoCents: 0,
    totalImpuestosTrasladadosCents: 16000,
    totalCents: 116000,
    ...overrides,
  };
}

describe("finance/cfdi SAT CFDI 4.0 & PAC engine", () => {
  describe("validateMxRfc", () => {
    it("validates Persona Moral, Persona Física, and generic RFCs", () => {
      expect(validateMxRfc("dolf240101ab1")).toEqual({
        isValid: true,
        normalizedRfc: "DOLF240101AB1",
        personType: "FISICA",
        isGenericPublic: false,
        isGenericForeign: false,
      });

      expect(validateMxRfc("Ñ&A2001011A2")).toMatchObject({
        isValid: true,
        personType: "MORAL",
      });

      expect(validateMxRfc("XAXX010101000")).toEqual({
        isValid: true,
        normalizedRfc: "XAXX010101000",
        personType: "FISICA",
        isGenericPublic: true,
        isGenericForeign: false,
      });

      expect(validateMxRfc("XEXX010101000").isGenericForeign).toBe(true);
    });

    it("rejects malformed RFCs", () => {
      expect(validateMxRfc("ABC123").isValid).toBe(false);
      expect(validateMxRfc("ABCDE240101123").isValid).toBe(false);
      expect(validateMxRfc("AB240101123").isValid).toBe(false);
    });
  });

  describe("validateCfdi40Payload", () => {
    it("accepts valid nominative PUE and PPD invoices", () => {
      expect(validateCfdi40Payload(createBaseCfdi())).toEqual({ isValid: true, errors: [] });

      const ppd = createBaseCfdi({ metodoPago: "PPD", formaPago: "99" });
      expect(validateCfdi40Payload(ppd).isValid).toBe(true);
    });

    it("enforces 5-digit CP and PUE vs PPD FormaPago='99' rules", () => {
      const invalidPpd = createBaseCfdi({ metodoPago: "PPD", formaPago: "03" });
      const ppdRes = validateCfdi40Payload(invalidPpd);
      expect(ppdRes.isValid).toBe(false);
      expect(ppdRes.errors.map((e) => e.code)).toContain("PPD_REQUIRES_FORMA_PAGO_99");

      const invalidPue = createBaseCfdi({ metodoPago: "PUE", formaPago: "99" });
      expect(validateCfdi40Payload(invalidPue).errors.map((e) => e.code)).toContain(
        "PUE_FORBIDS_FORMA_PAGO_99"
      );

      const badCp = createBaseCfdi({
        lugarExpedicion: "6600",
        receptor: {
          ...createBaseCfdi().receptor,
          domicilioFiscalReceptor: "4410A",
        },
      });
      const cpCodes = validateCfdi40Payload(badCp).errors.map((e) => e.code);
      expect(cpCodes).toContain("INVALID_LUGAR_EXPEDICION");
      expect(cpCodes).toContain("INVALID_DOMICILIO_RECEPTOR");
    });

    it("enforces Global Invoice rules for XAXX010101000", () => {
      const validGlobal = createBaseCfdi({
        receptor: {
          rfc: "XAXX010101000",
          nombre: "PUBLICO EN GENERAL",
          domicilioFiscalReceptor: "06600",
          regimenFiscalReceptor: "616",
          usoCfdi: "S01",
        },
        informacionGlobal: {
          periodicidad: "01",
          meses: "12",
          anio: 2026,
        },
      });
      expect(validateCfdi40Payload(validGlobal)).toEqual({ isValid: true, errors: [] });

      const brokenGlobal = createBaseCfdi({
        receptor: {
          rfc: "XAXX010101000",
          nombre: "PUBLICO EN GENERAL",
          domicilioFiscalReceptor: "44100",
          regimenFiscalReceptor: "601",
          usoCfdi: "G03",
        },
      });
      const codes = validateCfdi40Payload(brokenGlobal).errors.map((e) => e.code);
      expect(codes).toEqual(
        expect.arrayContaining([
          "GLOBAL_REQUIRES_REGIMEN_616",
          "GLOBAL_REQUIRES_USO_S01",
          "GLOBAL_ZIP_MUST_MATCH_EXPEDITION",
          "GLOBAL_REQUIRES_INFORMACION_GLOBAL",
        ])
      );
    });

    it("enforces ObjetoImp and centavo total consistency", () => {
      const mismatch = createBaseCfdi({ totalCents: 999999 });
      expect(validateCfdi40Payload(mismatch).errors.map((e) => e.code)).toContain("TOTAL_MISMATCH");
    });
  });

  describe("buildFacturamaCfdiPayload & createSandboxPacAdapter", () => {
    it("maps domain CFDI payload to Facturama JSON with exact peso conversion", () => {
      const payload = buildFacturamaCfdiPayload(
        createBaseCfdi({
          conceptos: [
            {
              claveProdServ: "90101501",
              cantidad: 1,
              claveUnidad: "E48",
              descripcion: "Tacos al pastor",
              valorUnitarioCents: 1999,
              importeCents: 1999,
              descuentoCents: 0,
              objetoImp: "02",
              impuestos: [
                {
                  impuesto: "002",
                  tipoFactor: "Tasa",
                  rateBps: 1600,
                  baseCents: 1999,
                  importeCents: 320,
                },
              ],
            },
          ],
          subtotalCents: 1999,
          totalImpuestosTrasladadosCents: 320,
          totalCents: 2319,
        })
      );

      expect(payload.Items[0]).toMatchObject({
        ProductCode: "90101501",
        UnitPrice: 19.99,
        Subtotal: 19.99,
        Total: 23.19,
      });
      expect(payload.Items[0]?.Taxes?.[0]).toMatchObject({
        Name: "IVA",
        Rate: 0.16,
        Base: 19.99,
        Total: 3.2,
      });

      expect(() =>
        buildFacturamaCfdiPayload(createBaseCfdi({ metodoPago: "PPD", formaPago: "01" }))
      ).toThrow(CfdiValidationError);
    });

    it("stamps deterministic SAT UUIDv4 with XML/PDF placeholders and supports cancel", async () => {
      const pac = createSandboxPacAdapter({ fixedTimestamp: "2026-12-10T15:00:00.000Z" });
      const cfdiPayload = createBaseCfdi();

      const stamp1 = await pac.stamp({ cfdiPayload, idempotencyKey: "req-1" });
      const stamp2 = await pac.stamp({ cfdiPayload, idempotencyKey: "req-1" });
      const stampOther = await pac.stamp({ cfdiPayload, idempotencyKey: "req-2" });

      expect(stamp1.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
      );
      expect(stamp1.uuid).toBe(stamp2.uuid);
      expect(stamp1.uuid).not.toBe(stampOther.uuid);
      expect(stamp1.xmlContent).toContain(`UUID="${stamp1.uuid}"`);
      expect(stamp1.pdfContent).toContain(`UUID: ${stamp1.uuid}`);

      const cancelled = await pac.cancel({
        uuid: stamp1.uuid,
        emisorRfc: "DOLF240101AB1",
        motivo: "02",
      });
      expect(cancelled.status).toBe("CANCELLED");
      expect(cancelled.acuseXml).toContain(stamp1.uuid);

      await expect(
        pac.cancel({ uuid: stamp1.uuid, emisorRfc: "DOLF240101AB1", motivo: "01" })
      ).rejects.toThrow(CfdiValidationError);
    });
  });
});
