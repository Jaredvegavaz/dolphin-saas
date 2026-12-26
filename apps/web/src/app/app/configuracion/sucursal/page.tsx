import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { hasMemberPermission } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import { BranchSettingsForm } from "@/components/settings/BranchSettingsForm";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Datos de la sucursal" };
export const dynamic = "force-dynamic";

export default async function BranchSettingsPage() {
  const ctx = await requireTenantContext();
  if (!canManageCatalogContext(ctx)) redirect("/app");

  return (
    <BranchSettingsForm
      key={ctx.location.id}
      organizationName={ctx.organization.name}
      canRenameRestaurant={hasMemberPermission(ctx.memberRole, "canManageTeam")}
      location={ctx.location}
    />
  );
}
