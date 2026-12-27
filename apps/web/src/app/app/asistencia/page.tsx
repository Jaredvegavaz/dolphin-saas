import type { Metadata } from "next";
import { loadHrWorkspaceBootstrap } from "@/actions/hr-queries";
import { HrWorkspaceClient } from "@/components/hr/HrWorkspaceClient";
import { HR_TABS } from "@/components/team/StaffSectionTabs";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Horarios y asistencia",
};

export const dynamic = "force-dynamic";

export default async function AsistenciaPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string | string[] }>;
}) {
  const [{ ver }, ctx] = await Promise.all([searchParams, requireTenantContext()]);
  enforceAppRoleGuard(ctx.memberRole, "/app/asistencia");
  const initialData = await loadHrWorkspaceBootstrap(ctx);
  const requested = HR_TABS.find((tab) => tab === ver) ?? "attendance";

  return (
    <HrWorkspaceClient
      initialData={initialData}
      initialTab={requested === "payroll" && !initialData.canManageTeam ? "attendance" : requested}
      hiddenFeatures={ctx.organization.hiddenFeatures}
    />
  );
}
