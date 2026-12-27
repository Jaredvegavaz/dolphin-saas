"use server";

import { requireTenantContext } from "@/lib/session";
import { postShiftToLedgerSchema, type PostShiftToLedgerInput } from "@/schemas/finance";
import {
  canManageFinanceContext,
  revalidateFinancePaths,
  type FinanceActionResult,
} from "./finance-shared";
import { postClosedShifts, type PostedShifts } from "./finance-shift-ledger";

export async function postShiftToLedgerAction(
  rawInput: PostShiftToLedgerInput = {},
): Promise<FinanceActionResult<PostedShifts>> {
  const parsed = postShiftToLedgerSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Turno de caja inválido",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return { ok: false, error: "No cuentas con permiso para contabilizar pólizas" };
  }

  const result = await postClosedShifts(ctx, parsed.data.sessionId);
  if (result.ok) revalidateFinancePaths();
  return result;
}
