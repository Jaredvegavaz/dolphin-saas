import { describe, expect, it, vi } from "vitest";
import type { TenantSessionContext } from "../../lib/session";
import type { PosOrderDetailDto } from "../../components/pos/types";

vi.mock("@dolphin/db", () => ({ createId: () => "id" }));
vi.mock("@/lib/cfdi-availability", () => import("../../lib/cfdi-availability"));

import { buildCustomerReceiptTextFromOrder } from "../pos-printing-helpers";

const ctx = {
  organization: { name: "Casa Marea", rfc: null },
  location: { address: null, timezone: "America/Mexico_City" },
} as unknown as TenantSessionContext;

const order = {
  dailyFolio: 7,
  orderNumber: "A-0007",
  ticketCode: "TICKETZ9",
  state: "PAID",
  serviceType: "DINE_IN",
  createdAtIso: "2026-12-24T18:00:00.000Z",
  tableName: null,
  customerName: null,
  lines: [],
  payments: [],
  subtotalExclCents: 10000,
  taxCents: 1600,
  discountCents: 0,
  roundingDiffCents: 0,
  tipCents: 0,
  totalCents: 11600,
} as unknown as PosOrderDetailDto;

describe("customer receipt while invoicing is not available", () => {
  it("does not invite the customer to request an invoice", () => {
    const receipt = JSON.stringify(buildCustomerReceiptTextFromOrder(ctx, order));

    expect(receipt).toContain("A-0007");
    expect(receipt).not.toContain("TICKETZ9");
    expect(receipt).not.toMatch(/factura/i);
  });
});
