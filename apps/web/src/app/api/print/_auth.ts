import { NextResponse } from "next/server";
import {
  getTenantDb,
  parseMemberRoles,
  prisma,
  type MemberRole,
  type TenantContext,
} from "@dolphin/db";
import { getVerifiedOperator, type ActiveOperator } from "@/lib/operator-pin";
import { getServerSession } from "@/lib/session";
import {
  mapPosRoleToMemberRole,
  verifyStaffSessionCookie,
} from "@/lib/staff-session";
import { readStaffSessionCookie } from "@/lib/staff-session-cookies";

export interface PrintApiContext {
  organizationId: string;
  locationId: string;
  userId: string;
  actorUserId: string | null;
  memberRole: MemberRole;
  operator: ActiveOperator | null;
  tenantCtx: TenantContext;
}

export type PrintApiAuthResult =
  | { ok: true; ctx: PrintApiContext }
  | { ok: false; response: NextResponse };

export async function getPrintApiContext(
  requestedLocationId?: string,
): Promise<PrintApiAuthResult> {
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
          const orgId = employee.organizationId;
          const actorId = employee.userId ?? employee.id;
          const tenantDb = getTenantDb({
            organizationId: orgId,
            userId: actorId,
            role: memberRole,
          });
          const locations = await tenantDb.location.findMany({
            orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
            select: { id: true, isPrimary: true },
          });
          const targetLocId = requestedLocationId
            ? locations.find((loc) => loc.id === requestedLocationId)?.id
            : (locations.find((loc) => loc.id === verified.locationId)?.id ??
              locations.find((loc) => loc.id === employee.locationId)?.id ??
              locations.find((loc) => loc.isPrimary)?.id ??
              locations[0]?.id);
          if (!targetLocId) {
            return {
              ok: false,
              response: NextResponse.json(
                { error: "Sucursal no válida para esta organización" },
                { status: 403 },
              ),
            };
          }
          const tenantCtx: TenantContext = {
            organizationId: orgId,
            locationId: targetLocId,
            userId: actorId,
            role: memberRole,
          };
          return {
            ok: true,
            ctx: {
              organizationId: orgId,
              locationId: targetLocId,
              userId: actorId,
              actorUserId: employee.userId ?? null,
              memberRole,
              operator: {
                employeeId: employee.id,
                fullName: employee.fullName,
                posRole: employee.posRole,
                locationId: targetLocId,
                badgeCode: employee.badgeCode,
              },
              tenantCtx,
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
  const orgId = activeMembership.organizationId;

  const tenantDb = getTenantDb({
    organizationId: orgId,
    userId: session.user.id,
    role: memberRole,
  });

  const locations = await tenantDb.location.findMany({
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    select: { id: true, isPrimary: true },
  });

  const targetLocId = requestedLocationId
    ? locations.find((loc) => loc.id === requestedLocationId)?.id
    : (locations.find((loc) => loc.id === session.session.activeLocationId)
        ?.id ??
      locations.find((loc) => loc.isPrimary)?.id ??
      locations[0]?.id);

  if (!targetLocId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sucursal no válida para esta organización" },
        { status: 403 },
      ),
    };
  }

  const tenantCtx: TenantContext = {
    organizationId: orgId,
    locationId: targetLocId,
    userId: session.user.id,
    role: memberRole,
  };

  const operator = await getVerifiedOperator(tenantCtx);

  return {
    ok: true,
    ctx: {
      organizationId: orgId,
      locationId: targetLocId,
      userId: session.user.id,
      actorUserId: session.user.id,
      memberRole,
      operator,
      tenantCtx,
    },
  };
}
