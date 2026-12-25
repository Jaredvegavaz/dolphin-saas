import { headers } from "next/headers";
import { hasMemberPermission } from "@dolphin/db";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { isPlatformAdminEmail } from "@/lib/platform-admin";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppAreaLayout({
  children,
}: {
  children: ReactNode;
}) {
  const ctx = await requireTenantContext();
  const requestHeaders = await headers();
  enforceAppRoleGuard(ctx.memberRole, requestHeaders.get("x-dolphin-pathname"));
  const canManageBranches = hasMemberPermission(ctx.memberRole, "canManageTeam");

  return (
    <AppShell
      organization={ctx.organization}
      memberRole={ctx.memberRole}
      canManageBranches={canManageBranches}
      isPlatformAdmin={!ctx.isStaffSession && isPlatformAdminEmail(ctx.user.email)}
      location={ctx.location}
      locations={ctx.locations}
      operator={ctx.operator}
      user={ctx.user}
    >
      {children}
    </AppShell>
  );
}
