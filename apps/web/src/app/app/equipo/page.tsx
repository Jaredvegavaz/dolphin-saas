import type { Metadata } from "next";
import { getTenantDb, hasMemberPermission } from "@dolphin/db";
import { TeamManagerClient } from "@/components/team/TeamManagerClient";
import { StaffSectionTabs } from "@/components/team/StaffSectionTabs";
import type { EmployeeRow } from "@/components/team/EmployeeDialogs";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Personal",
};

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/equipo");
  const db = getTenantDb(ctx.tenantCtx);

  const employees = await db.employee.findMany({
    orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    include: {
      location: {
        select: { name: true },
      },
    },
  });

  const rows: EmployeeRow[] = employees.map((emp) => ({
    id: emp.id,
    fullName: emp.fullName,
    email: emp.email,
    phone: emp.phone,
    badgeCode: emp.badgeCode,
    posRole: emp.posRole,
    locationId: emp.locationId,
    locationName: emp.location.name,
    isActive: emp.isActive,
    hasPin: Boolean(emp.pinHash),
  }));

  const canManageTeam = hasMemberPermission(ctx.memberRole, "canManageTeam");

  return (
    <TeamManagerClient
      organizationSlug={ctx.organization.slug}
      employees={rows}
      locations={ctx.locations}
      activeLocationId={ctx.location.id}
      canManageTeam={canManageTeam}
      sectionTabs={
        <StaffSectionTabs
          active="team"
          hiddenFeatures={ctx.organization.hiddenFeatures}
          canManageTeam={canManageTeam}
        />
      }
    />
  );
}
