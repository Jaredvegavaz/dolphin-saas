import type { Metadata } from "next";
import { loadHrWorkspaceBootstrap } from "@/actions/hr-queries";
import { HrWorkspaceClient } from "@/components/hr/HrWorkspaceClient";
import { StaffSectionTabs } from "@/components/team/StaffSectionTabs";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Horarios y asistencia",
};

export const dynamic = "force-dynamic";

export default async function AsistenciaPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/asistencia");
  const initialData = await loadHrWorkspaceBootstrap(ctx);

  return (
    <div className="flex flex-col gap-4">
      <StaffSectionTabs active="attendance" hiddenFeatures={ctx.organization.hiddenFeatures} />
      <HrWorkspaceClient initialData={initialData} />
    </div>
  );
}
