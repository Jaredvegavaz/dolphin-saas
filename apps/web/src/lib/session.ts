import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  getTenantDb,
  parseMemberRoles,
  prisma,
  type MemberRole,
  type TaxZone,
  type TenantContext,
  type TenantTxClient,
} from "@dolphin/db";
import { auth } from "./auth";
import { getVerifiedOperator, type ActiveOperator } from "./operator-pin";
import { parseHiddenFeatures, type RestaurantFeature } from "./restaurant-features";
import {
  resolveStaffSessionContext,
  TENANT_LOCATION_SELECT,
} from "./staff-session-cookies";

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
  /** Parts of Dolphin this restaurant does not use. */
  hiddenFeatures: RestaurantFeature[];
}

export interface LocationSummary {
  id: string;
  name: string;
  slug: string;
  postalCode: string | null;
  address: string | null;
  phone: string | null;
  /** Printed under the restaurant name and at the end of every bill. */
  ticketHeader: string | null;
  ticketFooter: string | null;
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
  isStaffSession: boolean;
  actorUserId: string | null;
  tenantCtx: TenantContext;
}

const WAITER_RESTRICTED_APP_PREFIXES = [
  "/app/equipo",
  "/app/asistencia",
  "/app/alineacion",
  "/app/inventario",
  "/app/clientes",
  "/app/finanzas",
  "/app/mi-dia",
  "/app/configuracion",
  "/app/caja",
] as const;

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

type SessionResolution =
  | { status: "unauthenticated" }
  | { status: "needs_onboarding" }
  | { status: "authenticated"; ctx: TenantSessionContext };

async function resolveSessionState(): Promise<SessionResolution> {
  const session = await getServerSession();
  if (!session) {
    const staffCtx = await resolveStaffSessionContext();
    return staffCtx
      ? { status: "authenticated", ctx: staffCtx }
      : { status: "unauthenticated" };
  }

  const memberships = await prisma.member.findMany({
    where: { userId: session.user.id },
    include: {
      organization: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (memberships.length === 0) {
    return { status: "needs_onboarding" };
  }

  const activeMembership =
    memberships.find(
      (m) => m.organizationId === session.session.activeOrganizationId,
    ) ?? memberships[0];

  if (!activeMembership || !activeMembership.organization.onboardingCompleted) {
    return { status: "needs_onboarding" };
  }

  const parsedRoles = parseMemberRoles(activeMembership.role);
  const memberRole: MemberRole = parsedRoles[0] ?? "cashier";
  const org = activeMembership.organization;

  const tenantDb = getTenantDb({
    organizationId: org.id,
    userId: session.user.id,
    role: memberRole,
  });

  const locations = await tenantDb.location.findMany({
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    select: TENANT_LOCATION_SELECT,
  });

  if (locations.length === 0) {
    return { status: "needs_onboarding" };
  }

  const resolvedLocation =
    locations.find((loc) => loc.id === session.session.activeLocationId) ??
    locations.find((loc) => loc.isPrimary) ??
    locations[0];

  if (!resolvedLocation) {
    return { status: "needs_onboarding" };
  }

  if (
    session.session.activeOrganizationId !== org.id ||
    session.session.activeLocationId !== resolvedLocation.id
  ) {
    await prisma.session.update({
      where: { id: session.session.id },
      data: {
        activeOrganizationId: org.id,
        activeLocationId: resolvedLocation.id,
      },
    });
  }

  const tenantCtx: TenantContext = {
    organizationId: org.id,
    locationId: resolvedLocation.id,
    userId: session.user.id,
    role: memberRole,
  };

  const operator = await getVerifiedOperator(tenantCtx);

  return {
    status: "authenticated",
    ctx: {
      sessionId: session.session.id,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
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
      locations,
      operator,
      isStaffSession: false,
      actorUserId: session.user.id,
      tenantCtx,
    },
  };
}

export async function getSessionContext(): Promise<TenantSessionContext | null> {
  const resolution = await resolveSessionState();
  return resolution.status === "authenticated" ? resolution.ctx : null;
}

export async function requireTenantContext(): Promise<TenantSessionContext> {
  const resolution = await resolveSessionState();
  if (resolution.status === "unauthenticated") {
    redirect("/login?expired=1");
  }
  if (resolution.status === "needs_onboarding") {
    redirect("/onboarding");
  }
  return resolution.ctx;
}

export function enforceAppRoleGuard(
  memberRole: MemberRole,
  pathname?: string | null,
): void {
  if (memberRole === "kitchen") {
    redirect("/cocina");
  }
  if (memberRole === "waiter" && pathname) {
    const isRestricted = WAITER_RESTRICTED_APP_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
    if (isRestricted) {
      redirect("/meseros");
    }
  }
}

export async function resolveRequiredActorUserId(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
): Promise<string> {
  if (ctx.actorUserId) {
    return ctx.actorUserId;
  }
  const fallbackMember = await tx.member.findFirst({
    orderBy: { createdAt: "asc" },
    select: { userId: true },
  });
  if (!fallbackMember) {
    throw new Error("No se encontró un usuario administrador en la organización");
  }
  return fallbackMember.userId;
}
