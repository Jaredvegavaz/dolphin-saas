import type { Metadata } from "next";
import { hasMemberPermission } from "@dolphin/db";
import { BranchOverviewClient } from "@/components/dashboard/BranchOverviewClient";
import { getBranchNowSummary } from "@/lib/branch-now";
import { getBranchSales } from "@/lib/branch-sales";
import { getDayOverview } from "@/lib/day-overview";
import { getFirstSteps } from "@/lib/first-steps";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Resumen",
};

export const dynamic = "force-dynamic";

export default async function AppHomePage() {
  const ctx = await requireTenantContext();
  const canToggleBranch = hasMemberPermission(ctx.memberRole, "canOpenCloseShift");
  const canSeeAllBranches = hasMemberPermission(ctx.memberRole, "canManageFinance");
  const [now, firstSteps, day, branchSales] = await Promise.all([
    getBranchNowSummary(ctx),
    getFirstSteps(ctx),
    // Whoever closes the shift already sees what was sold.
    canToggleBranch ? getDayOverview(ctx) : null,
    canSeeAllBranches ? getBranchSales(ctx) : [],
  ]);

  return (
    <BranchOverviewClient
      location={ctx.location}
      memberRole={ctx.memberRole}
      now={now}
      day={day}
      branchSales={branchSales}
      firstSteps={firstSteps}
      canToggleBranch={canToggleBranch}
      todayIso={new Date().toISOString()}
    />
  );
}
