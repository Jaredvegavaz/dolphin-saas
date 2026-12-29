import { cookies } from "next/headers";
import {
  getTenantDb,
  prisma,
  type TenantContext,
} from "@dolphin/db";
import { clearOperatorCookie } from "./operator-pin";
import { parseHiddenFeatures } from "./restaurant-features";
import type { LocationSummary, TenantSessionContext } from "./session";
import {
  mapPosRoleToMemberRole,
  signStaffSessionCookie,
  STAFF_SESSION_COOKIE_NAME,
  STAFF_SESSION_TTL_SECONDS,
  verifyStaffSessionCookie,
  type StaffSessionPayload,
} from "./staff-session";

export const TENANT_LOCATION_SELECT = {
  id: true,
  name: true,
  slug: true,
  postalCode: true,
  address: true,
  phone: true,
  ticketHeader: true,
  ticketFooter: true,
  timezone: true,
  taxZone: true,
  isOpen: true,
  isPrimary: true,
} as const;

export async function setStaffSessionCookie(
  input: Omit<StaffSessionPayload, "exp">,
): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + STAFF_SESSION_TTL_SECONDS;
  const token = signStaffSessionCookie({ ...input, exp });
  const cookieStore = await cookies();
  cookieStore.set(STAFF_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STAFF_SESSION_TTL_SECONDS,
  });
}

export async function clearStaffSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(STAFF_SESSION_COOKIE_NAME);
}

export async function readStaffSessionCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(STAFF_SESSION_COOKIE_NAME)?.value ?? null;
}

async function clearInvalidStaffCookiesQuietly(): Promise<void> {
  try {
    await clearStaffSessionCookie();
    await clearOperatorCookie();
  } catch {
    // Cookie writes are rejected during Server Component render; proxy handles cleanup on redirect.
  }
}

export async function resolveStaffSessionContext(): Promise<TenantSessionContext | null> {
  let rawToken: string | null = null;
  try {
    rawToken = await readStaffSessionCookie();
  } catch {
    return null;
  }

  if (!rawToken) {
    return null;
  }

  const verified = verifyStaffSessionCookie(rawToken);
  if (!verified) {
    await clearInvalidStaffCookiesQuietly();
    return null;
  }

  const employee = await prisma.employee.findFirst({
    where: {
      id: verified.employeeId,
      organizationId: verified.organizationId,
      isActive: true,
      sessionVersion: verified.sessionVersion,
    },
    include: {
      organization: true,
      location: {
        select: TENANT_LOCATION_SELECT,
      },
    },
  });

  if (!employee || !employee.organization.onboardingCompleted) {
    await clearInvalidStaffCookiesQuietly();
    return null;
  }

  const memberRole = mapPosRoleToMemberRole(employee.posRole);
  const org = employee.organization;
  const tenantDb = getTenantDb({
    organizationId: org.id,
    userId: employee.userId ?? employee.id,
    role: memberRole,
  });

  const locations: LocationSummary[] = await tenantDb.location.findMany({
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    select: TENANT_LOCATION_SELECT,
  });

  const resolvedLocation =
    locations.find((loc) => loc.id === verified.locationId) ??
    locations.find((loc) => loc.id === employee.locationId) ??
    employee.location ??
    locations.find((loc) => loc.isPrimary) ??
    locations[0];

  if (!resolvedLocation) {
    await clearInvalidStaffCookiesQuietly();
    return null;
  }

  const tenantCtx: TenantContext = {
    organizationId: org.id,
    locationId: resolvedLocation.id,
    ...(employee.userId ? { userId: employee.userId } : {}),
    role: memberRole,
  };

  return {
    sessionId: `staff:${employee.id}:${employee.sessionVersion}`,
    user: {
      id: employee.id,
      name: employee.fullName,
      email: employee.email ?? "",
      image: null,
    },
    organization: {
      id: org.id,
      name: org.name,
      slug: org.slug,
      currencyCode: org.currencyCode,
      timezone: org.timezone,
      onboardingCompleted: org.onboardingCompleted,
      rfc: org.rfc,
      legalName: org.legalName,
      regimenFiscal: org.regimenFiscal,
      hiddenFeatures: parseHiddenFeatures(org.hiddenFeatures),
    },
    memberRole,
    location: resolvedLocation,
    locations: locations.length > 0 ? locations : [resolvedLocation],
    operator: {
      employeeId: employee.id,
      fullName: employee.fullName,
      posRole: employee.posRole,
      locationId: resolvedLocation.id,
      badgeCode: employee.badgeCode,
    },
    isStaffSession: true,
    actorUserId: employee.userId ?? null,
    tenantCtx,
  };
}
