import { describe, expect, it } from "vitest";
import {
  applyAvcoIncoming,
  computeReorderSuggestions,
  convertQuantity,
} from "@dolphin/domain";
import {
  createPurchaseOrderSchema,
  formatCentsToInput,
  generateReorderPosSchema,
  parseNonNegativeQtyString,
  parsePesosToCents,
  parsePositiveQtyString,
  postGoodsReceiptSchema,
  supplierPriceUpsertSchema,
  supplierUpsertSchema,
  transitionPurchaseOrderSchema,
} from "../purchasing";

describe("purchasing quantity and money helpers", () => {
  it("parses positive and non-negative decimal quantities to 4 decimals", () => {
    expect(parsePositiveQtyString("5")).toBe("5.0000");
    expect(parsePositiveQtyString("2.375")).toBe("2.3750");
    expect(parsePositiveQtyString("0")).toBeNull();
    expect(parsePositiveQtyString("-1")).toBeNull();
    expect(parsePositiveQtyString("1.23456")).toBeNull();
    expect(parseNonNegativeQtyString("0")).toBe("0.0000");
    expect(parseNonNegativeQtyString("3.5")).toBe("3.5000");
    expect(parseNonNegativeQtyString("-0.1")).toBeNull();
  });

  it("converts MXN pesos deterministically to integer cents", () => {
    expect(parsePesosToCents("380")).toBe(38000);
    expect(parsePesosToCents("$1,250.75")).toBe(125075);
    expect(parsePesosToCents("-5")).toBeNull();
    expect(formatCentsToInput(52000)).toBe("520.00");
  });
});

describe("supplierUpsertSchema & supplierPriceUpsertSchema", () => {
  it("normalizes RFC and email for valid suppliers", () => {
    const parsed = supplierUpsertSchema.parse({
      name: "Mariscos del Pacífico S.A. de C.V.",
      taxId: " mpa180312kl9 ",
      email: "Pedidos@MariscosPacifico.MX",
      phone: "+52 55 4120 8800",
      paymentDays: 15,
      leadDays: 1,
      notes: "Entregas antes de las 09:00",
    });
    expect(parsed.taxId).toBe("MPA180312KL9");
    expect(parsed.email).toBe("pedidos@mariscospacifico.mx");
    expect(parsed.isActive).toBe(true);
  });

  it("rejects malformed RFC and negative credit/lead days", () => {
    expect(
      supplierUpsertSchema.safeParse({
        name: "Proveedor Test",
        taxId: "INVALIDO",
        paymentDays: 0,
        leadDays: 1,
      }).success,
    ).toBe(false);

    expect(
      supplierUpsertSchema.safeParse({
        name: "Proveedor Test",
        paymentDays: -1,
        leadDays: 1,
      }).success,
    ).toBe(false);
  });

  it("validates supplier price entry minQty, cents, and priority", () => {
    const valid = supplierPriceUpsertSchema.parse({
      supplierId: "sup_1",
      itemId: "item_1",
      purchaseUomId: "uom_kg",
      minQty: "2.5",
      unitPriceCents: 38000,
      leadDays: 1,
      priority: 1,
    });
    expect(valid.minQty).toBe("2.5000");
    expect(valid.locationId).toBeNull();

    expect(
      supplierPriceUpsertSchema.safeParse({
        supplierId: "sup_1",
        itemId: "item_1",
        purchaseUomId: "uom_kg",
        minQty: "0",
        unitPriceCents: 38000,
        leadDays: 1,
        priority: 0,
      }).success,
    ).toBe(false);
  });
});

describe("reorder & purchase order lifecycle schemas", () => {
  it("validates reorder cart PO generation payloads", () => {
    const valid = generateReorderPosSchema.parse({
      items: [
        {
          itemId: "item_1",
          supplierId: "sup_1",
          purchaseUomId: "uom_kg",
          qty: 5,
          unitPriceCents: 38000,
        },
      ],
    });
    expect(valid.items[0]?.qty).toBe("5.0000");

    expect(generateReorderPosSchema.safeParse({ items: [] }).success).toBe(
      false,
    );
  });

  it("validates manual PO creation and transition payloads", () => {
    const po = createPurchaseOrderSchema.parse({
      supplierId: "sup_1",
      vendorRef: "COT-8841",
      lines: [
        {
          itemId: "item_1",
          purchaseUomId: "uom_kg",
          orderedQty: "5",
          unitPriceCents: 38000,
          taxRateBps: 1600,
        },
      ],
    });
    expect(po.lines[0]?.orderedQty).toBe("5.0000");
    expect(po.lines[0]?.taxRateBps).toBe(1600);

    expect(
      createPurchaseOrderSchema.safeParse({
        supplierId: "sup_1",
        lines: [],
      }).success,
    ).toBe(false);

    expect(
      transitionPurchaseOrderSchema.safeParse({
        purchaseOrderId: "po_1",
        vendorRef: "REM-100",
      }).success,
    ).toBe(true);
  });

  it("validates kitchen-door goods receipt with backorder vs closePartial", () => {
    const partialWithBackorder = postGoodsReceiptSchema.parse({
      purchaseOrderId: "po_1",
      destZoneId: "zone_cold",
      deliveryNoteRef: "REM-2026-09",
      closePartial: false,
      lines: [
        {
          purchaseOrderLineId: "pol_1",
          receivedQty: "3.5",
          unitCostCents: 39000,
        },
        {
          purchaseOrderLineId: "pol_2",
          receivedQty: "0",
          unitCostCents: 52000,
        },
      ],
    });
    expect(partialWithBackorder.closePartial).toBe(false);
    expect(partialWithBackorder.lines[0]?.receivedQty).toBe("3.5000");

    expect(
      postGoodsReceiptSchema.safeParse({
        purchaseOrderId: "po_1",
        destZoneId: "zone_cold",
        closePartial: false,
        lines: [
          {
            purchaseOrderLineId: "pol_1",
            receivedQty: "0",
            unitCostCents: 39000,
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      postGoodsReceiptSchema.safeParse({
        purchaseOrderId: "po_1",
        destZoneId: "zone_cold",
        closePartial: true,
        lines: [
          { purchaseOrderLineId: "pol_1", receivedQty: "1", unitCostCents: 100 },
          { purchaseOrderLineId: "pol_1", receivedQty: "2", unitCostCents: 100 },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("domain integration invariants for purchasing", () => {
  it("converts purchase UoM to stock UoM and updates AVCO sub-cent cost cleanly", () => {
    const g = { id: "g", categoryId: "WEIGHT", absoluteFactor: "1" };
    const kg = { id: "kg", categoryId: "WEIGHT", absoluteFactor: "1000" };
    const stockQty = convertQuantity({ qty: "5", fromUom: kg, toUom: g });
    expect(stockQty.toString()).toBe("5000");

    const avco = applyAvcoIncoming({
      priorQty: "8000",
      priorAvgUnitCostCents: 38,
      priorAvgCostSubCents: 0,
      incomingQty: stockQty.toString(),
      incomingTotalCostCents: 200000, // 5 kg @ $400/kg -> 40 cents/g
    });
    expect(avco.newQty.toString()).toBe("13000");
    // (8000*38 + 200000) / 13000 = 504000 / 13000 = 38.76923 -> 38 cents, 7692 subCents
    expect(avco.avgUnitCostCents).toBe(38);
    expect(avco.avgCostSubCents).toBe(7692);
  });

  it("evaluates reorder suggestions in purchase UoM", () => {
    const g = { id: "g", categoryId: "WEIGHT", absoluteFactor: "1" };
    const kg = { id: "kg", categoryId: "WEIGHT", absoluteFactor: "1000" };
    const result = computeReorderSuggestions([
      {
        itemId: "item_limon",
        itemName: "Limón Colima",
        stockUom: g,
        purchaseUom: kg,
        onHandQty: "1500",
        incomingQty: "0",
        outgoingQty: "0",
        minQty: "3000",
        maxQty: "12000",
        leadDays: 1,
        lookbackConsumptionQty: "7000",
        lookbackDays: 14,
        purchaseUnitCostCents: 5000,
      },
    ]);
    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0]?.urgency).toBe("BELOW_MIN");
    expect(result.suggestions[0]?.suggestedPurchaseQty.toString()).toBe("11");
  });
});
