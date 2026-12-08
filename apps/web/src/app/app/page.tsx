import type { Metadata } from "next";
import { getTenantDb, hasMemberPermission } from "@dolphin/db";
import { BranchOverviewClient } from "@/components/dashboard/BranchOverviewClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Inicio",
};

export const dynamic = "force-dynamic";

export default async function AppHomePage() {
  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);

  const [activeEmployeesInBranch, totalEmployeesInOrg] = await Promise.all([
    db.employee.count({
      where: {
        locationId: ctx.location.id,
        isActive: true,
      },
    }),
    db.employee.count({
      where: {
        isActive: true,
      },
    }),
  ]);

  const canToggleBranch = hasMemberPermission(
    ctx.memberRole,
    "canOpenCloseShift",
  );

  return (
    <BranchOverviewClient
      organization={ctx.organization}
      location={ctx.location}
      locationsCount={ctx.locations.length}
      activeEmployeesInBranch={activeEmployeesInBranch}
      totalEmployeesInOrg={totalEmployeesInOrg}
      operator={ctx.operator}
      canToggleBranch={canToggleBranch}
    />
  );
}
