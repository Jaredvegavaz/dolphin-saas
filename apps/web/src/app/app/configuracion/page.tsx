import type { Metadata } from "next";
import { getAdminStorefrontWorkspaceBootstrap } from "@/actions/storefront-admin-actions";
import { ConfigWorkspaceClient } from "@/components/storefront/ConfigWorkspaceClient";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Configuración" };
export const dynamic = "force-dynamic";

export default async function ConfiguracionPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/configuracion");
  const bootstrap = await getAdminStorefrontWorkspaceBootstrap(ctx);

  return <ConfigWorkspaceClient bootstrap={bootstrap} />;
}
