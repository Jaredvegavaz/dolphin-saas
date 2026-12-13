import type { Metadata } from "next";
import { loadCrmWorkspaceData } from "@/actions/crm-queries";
import { CrmWorkspaceClient } from "@/components/crm/CrmWorkspaceClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Clientes y Lealtad",
};

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const ctx = await requireTenantContext();
  const data = await loadCrmWorkspaceData(ctx);

  return <CrmWorkspaceClient data={data} />;
}
