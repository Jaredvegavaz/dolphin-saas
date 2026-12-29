import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadFinanceWorkspaceData } from "@/actions/finance-queries";
import { canManageFinanceContext } from "@/actions/finance-shared";
import { FinanceWorkspaceClient } from "@/components/finance/FinanceWorkspaceClient";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Finanzas",
};

export const dynamic = "force-dynamic";

export default async function FinanzasPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/finanzas");

  // Money of the whole restaurant: only for who runs it.
  if (!canManageFinanceContext(ctx)) redirect("/app");

  const data = await loadFinanceWorkspaceData("month");
  return <FinanceWorkspaceClient data={data} />;
}
