import type { Metadata } from "next";
import { hasMemberPermission } from "@dolphin/db";
import { canManageFinanceContext } from "@/actions/finance-shared";
import { BranchOverviewClient } from "@/components/dashboard/BranchOverviewClient";
import { getBranchNowSummary } from "@/lib/branch-now";
import { loadSalesPulse } from "@/lib/owner-day-query";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Inicio",
};

export const dynamic = "force-dynamic";

export default async function AppHomePage() {
  const ctx = await requireTenantContext();
  const [now, pulse] = await Promise.all([
    getBranchNowSummary(ctx),
    canManageFinanceContext(ctx) ? loadSalesPulse(ctx) : null,
  ]);

  const canToggleBranch = hasMemberPermission(
    ctx.memberRole,
    "canOpenCloseShift",
  );

  return (
    <BranchOverviewClient
      organization={ctx.organization}
      location={ctx.location}
      memberRole={ctx.memberRole}
      now={now}
      pulse={pulse}
      branchCount={ctx.locations.length}
      canToggleBranch={canToggleBranch}
    />
  );
}
