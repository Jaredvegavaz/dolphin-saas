import { describe, expect, it } from "vitest";
import { buildKitchenTicket } from "./kitchen-ticket";
import { buildCustomerReceipt } from "./customer-receipt";
import { buildCashShiftTicket } from "./cash-shift-ticket";

describe("thermal tickets (kitchen delta, customer receipt + CFDI, pre-bill, Z-close)", () => {
  it("builds kitchen delta ticket with allergy banner & cancellations and strictly zero prices", () => {
    const ticket = buildKitchenTicket(
      {
        businessName: "Taqueria El Sol",
        stationName: "Cocina Caliente",
        courseName: "Platos Fuertes",
        ticketKind: "DELTA",
        folio: 104,
        roundNumber: 2,
        tableNumber: "Mesa 4",
        orderType: "DINE_IN",
        waiterName: "Carlos Méndez",
        createdAt: "2026-10-14T19:30:00.000Z",
        allergyAlerts: ["ALERGIA SEVERA AL CACAHUATE"],
        notes: "Servir rapido",
        items: [
          {
            quantity: 2,
            name: "Gringa al Pastor",
            action: "ADD",
            selectedModifiers: [{ name: "Sin Cebolla" }, { name: "Queso Extra" }],
            notes: "Bien doradita",
          },
          {
            quantity: 1,
            name: "Taco de Bistec",
            action: "MODIFY",
          },
          {
            quantity: 1,
            name: "Agua de Horchata",
            action: "CANCEL",
          },
        ],
      },
      "58mm"
    );

    expect(ticket.text).toContain("Taqueria El Sol");
    expect(ticket.text).toContain("[ COCINA CALIENTE ]");
    expect(ticket.text).toContain("*** CAMBIOS COCINA ***");
    expect(ticket.text).toContain("ALERTA ALERGIA MEDICA");
    expect(ticket.text).toContain("CACAHUATE");
    expect(ticket.text).toContain("[MODIFICADO]");
    expect(ticket.text).toContain("--- CANCELACIONES ---");
    expect(ticket.text).toContain("[CANCELADO] -1x Agua de Horchata");
    expect(ticket.text).not.toContain("$");
    expect(ticket.text).not.toContain("Dolphin POS"); // decoupled from hardcoded branding
    expect(ticket.lines.every((l) => l.length <= 32)).toBe(true);

    const cancelOnly = buildKitchenTicket(
      {
        ticketKind: "CANCELLATION",
        folio: 105,
        orderType: "PICKUP",
        createdAt: "2026-10-14T19:35:00.000Z",
        items: [],
        cancelledItems: [{ quantity: 3, name: "Quesadillas" }],
      },
      "80mm"
    );
    expect(cancelOnly.text).toContain("*** CANCELACION COCINA ***");
    expect(cancelOnly.text).toContain("[CANCELADO] -3x Quesadillas");
    expect(cancelOnly.lines.every((l) => l.length <= 48)).toBe(true);
  });

  it("builds customer receipt with taxes, payments, CFDI self-invoice slot, and pre-bill tips", () => {
    const receipt = buildCustomerReceipt(
      {
        businessName: "Casa Oaxaca",
        rfc: "CAO210512AB3",
        address: "Av. Reforma 100, CDMX",
        phone: "55 1234 5678",
        folio: 205,
        orderNumber: "POS-000205",
        tableNumber: "Mesa 7",
        customerName: "Juan Perez",
        orderType: "DINE_IN",
        createdAt: "2026-10-14T20:15:00.000Z",
        items: [
          {
            quantity: 2,
            name: "Tlayuda",
            unitPriceCents: 15000,
            totalPriceCents: 30000,
            selectedModifiers: [{ name: "Queso Oaxaca Extra", priceExtraCents: 2500 }],
            notes: "Sin chile",
          },
        ],
        subtotalCents: 25862,
        discountCents: 1000,
        serviceFeeCents: 500,
        deliveryFeeCents: 0,
        roundingDiffCents: 38,
        taxBreakdown: [{ label: "IVA 16%", amountCents: 4138 }],
        totalCents: 29500,
        payments: [
          {
            methodLabel: "Efectivo",
            amountCents: 29500,
            tipCents: 3000,
            amountReceivedCents: 35000,
            changeGivenCents: 2500,
          },
        ],
        cfdiSelfInvoice: {
          ticketCode: "X9K2M",
          orderNumber: "POS-000205",
          portalUrl: "https://factura.casaoaxaca.mx",
          instructions: "Facture dentro del mes en curso",
        },
        footerText: "Gracias por su visita",
      },
      "58mm"
    );

    expect(receipt.text).toContain("Casa Oaxaca");
    expect(receipt.text).toContain("RFC: CAO210512AB3");
    expect(receipt.text).toContain("IVA 16%");
    expect(receipt.text).toContain("AUTOFACTURACION CFDI");
    expect(receipt.text).toContain("Codigo: X9K2M");
    expect(receipt.text).toContain("Gracias por su visita");
    expect(receipt.text).not.toContain("Dolphin POS");
    expect(receipt.qrCodePayload).toBe("https://factura.casaoaxaca.mx");
    expect(receipt.lines.every((l) => l.length <= 32)).toBe(true);

    const preBill = buildCustomerReceipt(
      {
        businessName: "Casa Oaxaca",
        folio: 205,
        orderType: "DINE_IN",
        createdAt: "2026-10-14T20:15:00.000Z",
        isPreBill: true,
        items: [{ quantity: 1, name: "Mole", unitPriceCents: 20000, totalPriceCents: 20000 }],
        subtotalCents: 20000,
        totalCents: 20000,
        cfdiSelfInvoice: { ticketCode: "HIDDEN_ON_PREBILL" },
      },
      "80mm"
    );

    expect(preBill.text).toContain("PRE-CUENTA");
    expect(preBill.text).toContain("NO VALIDO COMO COMPROBANTE FISCAL");
    expect(preBill.text).toContain("10% sugerido:");
    expect(preBill.text).toContain("20% sugerido:");
    expect(preBill.text).not.toContain("HIDDEN_ON_PREBILL");
    expect(preBill.qrCodePayload).toBeUndefined();
    expect(preBill.lines.every((l) => l.length <= 48)).toBe(true);
  });

  it("builds cash shift Z-close ticket across all payment buckets without hardcoded brand", () => {
    const ticket = buildCashShiftTicket(
      {
        businessName: "Bistro Centro",
        branchName: "Sucursal Roma",
        terminalName: "Caja 1",
        shiftId: "shift_001",
        shiftCode: "POS/2026/009",
        openedBy: "Ana Lopez",
        closedBy: "Carlos Ruiz",
        openedAt: "2026-10-14T14:00:00.000Z",
        closedAt: "2026-10-14T22:00:00.000Z",
        initialCashCents: 100000,
        salesBreakdown: {
          cashCents: 450000,
          cardCents: 320000,
          transferCents: 110000,
          walletMpCents: 50000,
          deliveryPlatformPrepaidCents: 80000,
          deliveryPlatformCashCents: 20000,
          totalSalesCents: 1030000,
        },
        movements: {
          incomeCents: 50000,
          expenseCents: 20000,
          netCents: 30000,
        },
        tips: {
          cashTipsCents: 45000,
          cardTipsCents: 32000,
          transferTipsCents: 10000,
          walletMpTipsCents: 5000,
          totalTipsCents: 92000,
        },
        expectedCashCents: 625000,
        actualCashCents: 620000,
        differenceCents: -5000,
        notes: "Faltante de $50 en monedas",
      },
      "80mm"
    );

    expect(ticket.text).toContain("Bistro Centro");
    expect(ticket.text).toContain("Sucursal Roma");
    expect(ticket.text).toContain("Mercado Pago:");
    expect(ticket.text).toContain("Apps Prepago:");
    expect(ticket.text).toContain("Apps Efectivo:");
    expect(ticket.text).toContain("Diferencia (Faltante):");
    expect(ticket.text).toContain("-$50.00");
    expect(ticket.text).not.toContain("Dolphin POS");
    expect(ticket.lines.every((l) => l.length <= 48)).toBe(true);
  });
});
