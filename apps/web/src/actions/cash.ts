"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { executeCloseCashSession } from "@/components/cash/cash-close-service";
import {
  executeOpenCashSession,
  executeRegisterCashMovement,
  executeReprintShiftZ,
} from "@/components/cash/cash-session-service";
import type {
  CashActionResult,
  ClosedSessionReportPayload,
} from "@/components/cash/types";
import { requireTenantContext } from "@/lib/session";
import {
  closeCashSessionSchema,
  createCashMovementSchema,
  openCashSessionSchema,
  reprintShiftZSchema,
  type CloseCashSessionInput,
  type CreateCashMovementInput,
  type OpenCashSessionInput,
  type ReprintShiftZInput,
} from "@/schemas/cash";
import { postClosedShifts } from "./finance-shift-ledger";

export async function openCashSessionAction(
  rawInput: OpenCashSessionInput,
): Promise<CashActionResult<{ sessionId: string; code: string }>> {
  const parsed = openCashSessionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de apertura",
    };
  }

  const ctx = await requireTenantContext();
  const result = await executeOpenCashSession(ctx, parsed.data);
  if (result.ok) {
    revalidatePath("/app/caja");
    revalidatePath("/app");
  }
  return result;
}

export async function registerCashMovementAction(
  rawInput: CreateCashMovementInput,
): Promise<CashActionResult<{ movementId: string; expectedCashCents: number }>> {
  const parsed = createCashMovementSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del movimiento",
    };
  }

  const ctx = await requireTenantContext();
  const result = await executeRegisterCashMovement(ctx, parsed.data);
  if (result.ok) {
    revalidatePath("/app/caja");
  }
  return result;
}

export async function closeCashSessionAction(
  rawInput: CloseCashSessionInput,
): Promise<CashActionResult<ClosedSessionReportPayload>> {
  const parsed = closeCashSessionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      error: parsed.error.issues[0]?.message ?? "Revisa el conteo de cierre",
    };
  }

  const ctx = await requireTenantContext();
  const result = await executeCloseCashSession(ctx, parsed.data);
  if (result.ok) {
    revalidatePath("/app/caja");
    revalidatePath("/app/impresoras");
    revalidatePath("/app");
    // Finanzas adds up by itself. If it fails, the shift stays closed and waits there with a button.
    after(() => postClosedShifts(ctx));
  }
  return result;
}

export async function reprintShiftZTicketAction(
  rawInput: ReprintShiftZInput,
): Promise<CashActionResult<{ printJobId: string }>> {
  const parsed = reprintShiftZSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      error: parsed.error.issues[0]?.message ?? "Turno requerido",
    };
  }

  const ctx = await requireTenantContext();
  const result = await executeReprintShiftZ(ctx, parsed.data);
  if (result.ok) {
    revalidatePath("/app/impresoras");
  }
  return result;
}
