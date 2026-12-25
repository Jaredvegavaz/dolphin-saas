import { beforeEach, describe, expect, it, vi } from "vitest";
import { CFDI_UNAVAILABLE_ERROR } from "../../lib/cfdi-availability";

const touched = vi.hoisted(() => vi.fn());

vi.mock("@dolphin/db", () => ({
  prisma: { selfInvoiceToken: { findUnique: touched } },
  withTenantTransaction: touched,
}));
vi.mock("@dolphin/domain", () => ({ createSandboxPacAdapter: touched }));
vi.mock("@/lib/session", () => ({ requireTenantContext: touched }));
vi.mock("@/lib/cfdi-availability", () => import("../../lib/cfdi-availability"));
vi.mock("@/schemas/finance", () => ({}));
vi.mock("@/schemas/self-invoice", () => ({}));
vi.mock("../finance-cfdi-helpers", () => ({}));
vi.mock("../finance-shared", () => ({}));
vi.mock("../self-invoice-guards", () => ({}));
vi.mock("../self-invoice-helpers", () => ({}));

import { cancelCfdiAction, stampGlobalCfdiAction } from "../finance-cfdi";
import { claimSelfInvoiceAction, lookupSelfInvoiceTicketAction } from "../self-invoice";

describe("CFDI actions while invoicing is not available", () => {
  beforeEach(() => touched.mockClear());

  it.each([
    ["global invoice", stampGlobalCfdiAction],
    ["cancellation", cancelCfdiAction],
    ["self-invoice lookup", lookupSelfInvoiceTicketAction],
    ["self-invoice claim", claimSelfInvoiceAction],
  ])("rejects %s before touching the database or the PAC", async (_name, action) => {
    const result = await (action as (input: unknown) => Promise<unknown>)({});

    expect(result).toEqual({ ok: false, error: CFDI_UNAVAILABLE_ERROR });
    expect(touched).not.toHaveBeenCalled();
  });
});
