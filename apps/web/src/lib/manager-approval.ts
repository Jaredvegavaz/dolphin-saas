import type { TenantTxClient } from "@dolphin/db";
import { hasEffectivePosPermission } from "@/actions/pos-engine";
import { verifyManagerPinOverride } from "@/components/cash/cash-server-helpers";
import { PIN_LIMIT, takeAttempt } from "./attempt-limit";
import {
  resolveOrderAllowance,
  type OrderAllowanceDto,
  type OrderControls,
} from "./order-controls";
import type { TenantSessionContext } from "./session";

export function allowanceFromSession(
  ctx: TenantSessionContext,
  controls: OrderControls | null | undefined,
): OrderAllowanceDto {
  return resolveOrderAllowance(
    {
      // Only managers and owners open and close shifts.
      isManager: hasEffectivePosPermission(ctx, "canOpenCloseShift"),
      canVoidOrDiscount: hasEffectivePosPermission(ctx, "canVoidOrDiscount"),
    },
    controls ?? undefined,
  );
}

/** The first register of the branch is the one Vender charges with, and it holds the rules. */
export async function loadOrderAllowance(
  tx: Pick<TenantTxClient, "posTerminalConfig">,
  ctx: TenantSessionContext,
): Promise<OrderAllowanceDto> {
  const controls = await tx.posTerminalConfig.findFirst({
    where: { locationId: ctx.location.id, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { voidNeedsManager: true, maxSoloDiscountBps: true },
  });
  return allowanceFromSession(ctx, controls);
}

export type ManagerApproval =
  | { ok: true; approvedByEmployeeId: string | null }
  | { ok: false; error: string };

/** Lets the person go on alone, or asks for the PIN of a manager. */
export async function requireManagerApproval(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  input: { allowedAlone: boolean; managerPin: string | null | undefined },
): Promise<ManagerApproval> {
  if (input.allowedAlone) return { ok: true, approvedByEmployeeId: null };
  const pin = input.managerPin?.trim();
  if (!pin) return { ok: false, error: "Pide a un gerente que ponga su PIN" };

  const attempt = takeAttempt(PIN_LIMIT, `manager:${ctx.organization.id}:${ctx.user.id}`);
  if (!attempt.ok) return { ok: false, error: attempt.error };
  const manager = await verifyManagerPinOverride(tx, pin, ctx.location.id);
  if (!manager) return { ok: false, error: "Ese PIN no es de un gerente" };
  attempt.refund();
  return { ok: true, approvedByEmployeeId: manager.id };
}
