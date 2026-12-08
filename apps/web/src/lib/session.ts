import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  getTenantDb,
  parseMemberRoles,
  prisma,
  type MemberRole,
  type TaxZone,
  type TenantContext,
} from "@dolphin/db";
import { auth } from "./auth";
import { getVerifiedOperator, type ActiveOperator } from "./operator-pin";

export interface SessionUserSummary {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  currencyCode: string;
  timezone: string;
  onboardingCompleted: boolean;
  rfc: string | null;
  legalName: string | null;
  regimenFiscal: string | null;
}

export interface LocationSummary {
  id: string;
  name: string;
  slug: string;
  postalCode: string | null;
  address: string | null;
  timezone: string;
  taxZone: TaxZone;
  isOpen: boolean;
  isPrimary: boolean;
}

export interface TenantSessionContext {
  sessionId: string;
  user: SessionUserSummary;
  organization: OrganizationSummary;
  memberRole: MemberRole;
  location: LocationSummary;
  locations: LocationSummary[];
  operator: ActiveOperator | null;
  tenantCtx: TenantContext;
}

export async function getServerSession() {
  const requestHeaders = await headers();
  return auth.api.getSession({
    headers: requestHeaders,
  });
}

export async function requireAuthenticatedUser(): Promise<{
  sessionId: string;
  activeOrganizationId: string | null;
  activeLocationId: string | null;
  user: SessionUserSummary;
}> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login?expired=1");
  }

  return {
    sessionId: session.session.id,
    activeOrganizationId: session.session.activeOrganizationId ?? null,
    activeLocationId: session.session.activeLocationId ?? null,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
    },
  };
}

export async function getOnboardingStatusForUser(userId: string): Promise<{
  hasCompletedOrg: boolean;
}> {
  const membership = await prisma.member.findFirst({
    where: {
      userId,
      organization: { onboardingCompleted: true },
    },
    select: { id: true },
  });
  return { hasCompletedOrg: membership !== null };
}

export async function requireTenantContext(): Promise<TenantSessionContext> {
  const authed = await requireAuthenticatedUser();

  const memberships = await prisma.member.findMany({
    where: { userId: authed.user.id },
    include: {
      organization: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (memberships.length === 0) {
    redirect("/onboarding");
  }

  const activeMembership =
    memberships.find((m) => m.organizationId === authed.activeOrganizationId) ??
    memberships[0];

  if (!activeMembership || !activeMembership.organization.onboardingCompleted) {
    redirect("/onboarding");
  }

  const parsedRoles = parseMemberRoles(activeMembership.role);
  const memberRole: MemberRole = parsedRoles[0] ?? "cashier";
  const org = activeMembership.organization;

  const tenantDb = getTenantDb({
    organizationId: org.id,
    userId: authed.user.id,
    role: memberRole,
  });

  const locations = await tenantDb.location.findMany({
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      postalCode: true,
      address: true,
      timezone: true,
      taxZone: true,
      isOpen: true,
      isPrimary: true,
    },
  });

  if (locations.length === 0) {
    redirect("/onboarding");
  }

  const resolvedLocation =
    locations.find((loc) => loc.id === authed.activeLocationId) ??
    locations.find((loc) => loc.isPrimary) ??
    locations[0];

  if (!resolvedLocation) {
    redirect("/onboarding");
  }

  if (
    authed.activeOrganizationId !== org.id ||
    authed.activeLocationId !== resolvedLocation.id
  ) {
    await prisma.session.update({
      where: { id: authed.sessionId },
      data: {
        activeOrganizationId: org.id,
        activeLocationId: resolvedLocation.id,
      },
    });
  }

  const tenantCtx: TenantContext = {
    organizationId: org.id,
    locationId: resolvedLocation.id,
    userId: authed.user.id,
    role: memberRole,
  };

  const operator = await getVerifiedOperator(tenantCtx);

  return {
    sessionId: authed.sessionId,
    user: authed.user,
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
    },
    memberRole,
    location: resolvedLocation,
    locations,
    operator,
    tenantCtx,
  };
}
