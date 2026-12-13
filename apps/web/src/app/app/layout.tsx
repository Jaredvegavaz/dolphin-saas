import { headers } from "next/headers";
import { hasMemberPermission } from "@dolphin/db";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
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
      location={ctx.location}
      locations={ctx.locations}
      operator={ctx.operator}
      user={ctx.user}
    >
      {children}
    </AppShell>
  );
}
