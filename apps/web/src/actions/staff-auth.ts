"use server";

import { headers } from "next/headers";
import {
  createId,
  DEMO_ORGANIZATION_SLUG,
  getTenantDb,
  prisma,
  withTenantTransaction,
} from "@dolphin/db";
import { auth } from "@/lib/auth";
import { ensureDemoStaffPins } from "@/lib/demo-auth";
import { openKitchenOfTheDay } from "@/lib/kitchen-of-the-day";
import { setOperatorCookie, verifyEmployeePin } from "@/lib/operator-pin";
import { getServerSession } from "@/lib/session";
import {
  assertPinLoginRateLimit,
  clearPinLoginRateLimit,
  computePinLookupHash,
  extractClientIp,
  getDefaultRouteForPosRole,
  mapPosRoleToMemberRole,
  PinLoginRateLimitError,
  recordPinLoginFailure,
} from "@/lib/staff-session";
import { setStaffSessionCookie } from "@/lib/staff-session-cookies";
import {
  staffPinLoginSchema,
  type StaffPinLoginInput,
} from "@/schemas/staff-auth";

export type StaffPinLoginResult =
  | { ok: true; redirectTo: string; employeeName: string }
  | { ok: false; error: string };

const INVALID_PIN_MESSAGE =
  "Código de restaurante o PIN incorrecto. Verifica con tu gerente.";

export async function loginWithEmployeePinAction(
  rawInput: StaffPinLoginInput,
): Promise<StaffPinLoginResult> {
  const parsed = staffPinLoginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Ingresa un código y PIN válidos",
    };
  }

  const { restaurantCode, pin } = parsed.data;
  const requestHeaders = await headers();
  const clientIp = extractClientIp(requestHeaders);

  const organization = await prisma.organization.findUnique({
    where: { slug: restaurantCode },
    select: {
      id: true,
      slug: true,
      onboardingCompleted: true,
    },
  });

  if (!organization || !organization.onboardingCompleted) {
    const unknownKey = `slug:${restaurantCode}:${clientIp}`;
    try {
      assertPinLoginRateLimit(unknownKey);
    } catch (error) {
      if (error instanceof PinLoginRateLimitError) {
        return { ok: false, error: error.message };
      }
      throw error;
    }
    recordPinLoginFailure(unknownKey);
    return { ok: false, error: INVALID_PIN_MESSAGE };
  }

  if (organization.slug === DEMO_ORGANIZATION_SLUG) {
    await ensureDemoStaffPins(organization.id);
  }

  const rateKey = `org:${organization.id}:${clientIp}`;
  try {
    assertPinLoginRateLimit(rateKey);
  } catch (error) {
    if (error instanceof PinLoginRateLimitError) {
      return { ok: false, error: error.message };
    }
    throw error;
  }

  const pinLookupHash = computePinLookupHash(organization.id, pin);
  const employee = await prisma.employee.findFirst({
    where: {
      organizationId: organization.id,
      pinLookupHash,
      isActive: true,
    },
    select: {
      id: true,
      organizationId: true,
      locationId: true,
      userId: true,
      fullName: true,
      posRole: true,
      pinHash: true,
      sessionVersion: true,
    },
  });

  if (
    !employee ||
    !employee.pinHash ||
    !(await verifyEmployeePin(employee.pinHash, pin))
  ) {
    recordPinLoginFailure(rateKey);
    return { ok: false, error: INVALID_PIN_MESSAGE };
  }

  clearPinLoginRateLimit(rateKey);

  const existingSession = await getServerSession().catch(() => null);
  if (existingSession) {
    await auth.api
      .signOut({ headers: requestHeaders })
      .catch(() => undefined);
  }

  await setStaffSessionCookie({
    employeeId: employee.id,
    organizationId: employee.organizationId,
    locationId: employee.locationId,
    sessionVersion: employee.sessionVersion,
  });

  await setOperatorCookie({
    employeeId: employee.id,
    organizationId: employee.organizationId,
    locationId: employee.locationId,
    posRole: employee.posRole,
  });

  const memberRole = mapPosRoleToMemberRole(employee.posRole);
  await openKitchenOfTheDay(
    getTenantDb({
      organizationId: employee.organizationId,
      locationId: employee.locationId,
      role: memberRole,
    }),
    { employeeId: employee.id, posRole: employee.posRole, locationId: employee.locationId },
  );
  await withTenantTransaction(
    {
      organizationId: employee.organizationId,
      locationId: employee.locationId,
      ...(employee.userId ? { userId: employee.userId } : {}),
      role: memberRole,
    },
    async (tx) => {
      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: employee.organizationId,
          locationId: employee.locationId,
          actorUserId: employee.userId ?? null,
          actorEmployeeId: employee.id,
          action: "staff.pin_login",
          entityType: "Employee",
          entityId: employee.id,
          metadata: {
            posRole: employee.posRole,
            locationId: employee.locationId,
          },
        },
      });
    },
  );

  return {
    ok: true,
    redirectTo: getDefaultRouteForPosRole(employee.posRole),
    employeeName: employee.fullName,
  };
}
