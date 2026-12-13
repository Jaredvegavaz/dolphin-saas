import { NextResponse } from "next/server";
import {
  getTenantDb,
  parseMemberRoles,
  prisma,
  type MemberRole,
  type TenantContext,
} from "@dolphin/db";
import { getServerSession } from "../../../lib/session";
import {
  mapPosRoleToMemberRole,
  verifyStaffSessionCookie,
} from "../../../lib/staff-session";
import { readStaffSessionCookie } from "../../../lib/staff-session-cookies";

export interface RealtimeApiContext {
  organizationId: string;
  locationId: string;
  userId: string;
  memberRole: MemberRole;
  tenantCtx: TenantContext;
}

export type RealtimeApiAuthResult =
  | { ok: true; ctx: RealtimeApiContext }
  | { ok: false; response: NextResponse };

export async function getRealtimeApiContext(
  requestedLocationId?: string,
): Promise<RealtimeApiAuthResult> {
  const session = await getServerSession();
  if (!session) {
    let rawStaffToken: string | null = null;
    try {
      rawStaffToken = await readStaffSessionCookie();
    } catch {
      rawStaffToken = null;
    }

    if (rawStaffToken) {
      const verified = verifyStaffSessionCookie(rawStaffToken);
      if (verified) {
        const employee = await prisma.employee.findFirst({
          where: {
            id: verified.employeeId,
            organizationId: verified.organizationId,
            isActive: true,
            sessionVersion: verified.sessionVersion,
          },
          include: { organization: true },
        });
        if (employee && employee.organization.onboardingCompleted) {
          const memberRole = mapPosRoleToMemberRole(employee.posRole);
          const organizationId = employee.organizationId;
          const actorId = employee.userId ?? employee.id;
          const tenantDb = getTenantDb({
            organizationId,
            userId: actorId,
            role: memberRole,
          });
          const locations = await tenantDb.location.findMany({
            orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
            select: { id: true, isPrimary: true },
          });
          const targetLocationId = requestedLocationId
            ? locations.find((loc) => loc.id === requestedLocationId)?.id
            : (locations.find((loc) => loc.id === verified.locationId)?.id ??
              locations.find((loc) => loc.id === employee.locationId)?.id ??
              locations.find((loc) => loc.isPrimary)?.id ??
              locations[0]?.id);
          if (!targetLocationId) {
            return {
              ok: false,
              response: NextResponse.json(
                { error: "Sucursal no válida para esta organización" },
                { status: 403 },
              ),
            };
          }
          return {
            ok: true,
            ctx: {
              organizationId,
              locationId: targetLocationId,
              userId: actorId,
              memberRole,
              tenantCtx: {
                organizationId,
                locationId: targetLocationId,
                userId: actorId,
                role: memberRole,
              },
            },
          };
        }
      }
    }

    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sesión no autenticada" },
        { status: 401 },
      ),
    };
  }

  const memberships = await prisma.member.findMany({
    where: { userId: session.user.id },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });

  const activeMembership =
    memberships.find(
      (m) => m.organizationId === session.session.activeOrganizationId,
    ) ?? memberships[0];

  if (!activeMembership || !activeMembership.organization.onboardingCompleted) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No tienes acceso a una organización activa" },
        { status: 403 },
      ),
    };
  }

  const memberRole: MemberRole =
    parseMemberRoles(activeMembership.role)[0] ?? "cashier";
  const organizationId = activeMembership.organizationId;

  const tenantDb = getTenantDb({
    organizationId,
    userId: session.user.id,
    role: memberRole,
  });

  const locations = await tenantDb.location.findMany({
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    select: { id: true, isPrimary: true },
  });

  const targetLocationId = requestedLocationId
    ? locations.find((loc) => loc.id === requestedLocationId)?.id
    : (locations.find((loc) => loc.id === session.session.activeLocationId)
        ?.id ??
      locations.find((loc) => loc.isPrimary)?.id ??
      locations[0]?.id);

  if (!targetLocationId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sucursal no válida para esta organización" },
        { status: 403 },
      ),
    };
  }

  const tenantCtx: TenantContext = {
    organizationId,
    locationId: targetLocationId,
    userId: session.user.id,
    role: memberRole,
  };

  return {
    ok: true,
    ctx: {
      organizationId,
      locationId: targetLocationId,
      userId: session.user.id,
      memberRole,
      tenantCtx,
    },
  };
}
