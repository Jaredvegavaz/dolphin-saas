import type { Metadata } from "next";
import { hasMemberPermission } from "@dolphin/db";
import { BranchOverviewClient } from "@/components/dashboard/BranchOverviewClient";
import { getBranchNowSummary } from "@/lib/branch-now";
import { getFirstSteps } from "@/lib/first-steps";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Inicio",
};

export const dynamic = "force-dynamic";

export default async function AppHomePage() {
  const ctx = await requireTenantContext();
  const [now, firstSteps] = await Promise.all([getBranchNowSummary(ctx), getFirstSteps(ctx)]);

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
      firstSteps={firstSteps}
      canToggleBranch={canToggleBranch}
    />
  );
}
