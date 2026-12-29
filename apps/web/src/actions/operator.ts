"use server";

import { revalidatePath } from "next/cache";
import {
  createId,
  EmployeePosRole,
  getTenantDb,
  withTenantTransaction,
} from "@dolphin/db";
import { PIN_LIMIT, takeAttempt } from "@/lib/attempt-limit";
import {
  clearOperatorCookie,
  setOperatorCookie,
  verifyEmployeePin,
  type ActiveOperator,
} from "@/lib/operator-pin";
import { openKitchenOfTheDay, type KitchenOfTheDay } from "@/lib/kitchen-of-the-day";
import { requireTenantContext } from "@/lib/session";
import {
  switchOperatorPinSchema,
  type SwitchOperatorPinInput,
} from "@/schemas/employee";

export type OperatorActionResult =
  | { ok: true; operator: ActiveOperator; kitchen: KitchenOfTheDay }
  | { ok: false; error: string };

export async function switchOperatorByPinAction(
  rawInput: SwitchOperatorPinInput,
): Promise<OperatorActionResult> {
  const parsed = switchOperatorPinSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Ingresa un PIN válido",
    };
  }

  const ctx = await requireTenantContext();
  const attempt = takeAttempt(PIN_LIMIT, `operator:${ctx.organization.id}:${ctx.user.id}`);
  if (!attempt.ok) return attempt;

  const targetLocationId = parsed.data.locationId ?? ctx.location.id;
  const db = getTenantDb(ctx.tenantCtx);

  const candidates = await db.employee.findMany({
    where: {
      isActive: true,
      pinHash: { not: null },
      OR: [
        { locationId: targetLocationId },
        { posRole: EmployeePosRole.MANAGER },
      ],
    },
    select: {
      id: true,
      fullName: true,
      posRole: true,
      locationId: true,
      badgeCode: true,
      userId: true,
      pinHash: true,
    },
  });

  const sortedCandidates = [...candidates].sort((a, b) => {
    const aLocal = a.locationId === targetLocationId ? 0 : 1;
    const bLocal = b.locationId === targetLocationId ? 0 : 1;
    return aLocal - bLocal;
  });

  let matched: (typeof sortedCandidates)[number] | null = null;
  for (const candidate of sortedCandidates) {
    if (!candidate.pinHash) continue;
    const valid = await verifyEmployeePin(candidate.pinHash, parsed.data.pin);
    if (valid) {
      matched = candidate;
      break;
    }
  }

  if (!matched) {
    return {
      ok: false,
      error: "PIN incorrecto. Inténtalo de nuevo.",
    };
  }

  attempt.refund();
  await setOperatorCookie({
    employeeId: matched.id,
    organizationId: ctx.organization.id,
    locationId: targetLocationId,
    posRole: matched.posRole,
  });

  const kitchen = await openKitchenOfTheDay(db, {
    employeeId: matched.id,
    posRole: matched.posRole,
    locationId: targetLocationId,
  });

  await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    await tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: targetLocationId,
        actorUserId: ctx.actorUserId,
        actorEmployeeId: matched.id,
        action: "operator.switched",
        entityType: "Employee",
        entityId: matched.id,
        metadata: {
          posRole: matched.posRole,
          locationId: targetLocationId,
        },
      },
    });
  });

  revalidatePath("/app", "layout");
  return {
    ok: true,
    kitchen,
    operator: {
      employeeId: matched.id,
      fullName: matched.fullName,
      posRole: matched.posRole,
      locationId: matched.locationId,
      badgeCode: matched.badgeCode,
      userId: matched.userId,
    },
  };
}

export async function clearOperatorAction(): Promise<{ ok: true }> {
  await requireTenantContext();
  await clearOperatorCookie();
  revalidatePath("/app", "layout");
  return { ok: true };
}
