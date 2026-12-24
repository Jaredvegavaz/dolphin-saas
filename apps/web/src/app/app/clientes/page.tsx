import type { Metadata } from "next";
import { loadCrmWorkspaceData } from "@/actions/crm-queries";
import { CrmWorkspaceClient } from "@/components/crm/CrmWorkspaceClient";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Clientes y Lealtad",
};

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/clientes");
  const data = await loadCrmWorkspaceData(ctx);

  return <CrmWorkspaceClient data={data} />;
}
