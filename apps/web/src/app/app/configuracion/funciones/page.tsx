import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { hasMemberPermission } from "@dolphin/db";
import { FeatureSettings } from "@/components/settings/FeatureSettings";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Funciones" };
export const dynamic = "force-dynamic";

export default async function FeatureSettingsPage() {
  const ctx = await requireTenantContext();
  if (!hasMemberPermission(ctx.memberRole, "canManageTeam")) redirect("/app/configuracion");

  return <FeatureSettings hiddenFeatures={ctx.organization.hiddenFeatures} />;
}
