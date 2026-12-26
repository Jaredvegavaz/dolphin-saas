import type { Metadata } from "next";
import { GlassPanel } from "@dolphin/ui";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { SettingsMenu } from "@/components/settings/SettingsMenu";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";
import { getSettingsSummaries } from "@/lib/settings-overview";

export const metadata: Metadata = { title: "Ajustes" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/configuracion");

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-5 p-4 sm:p-6">
      <ScreenHeader title="Ajustes" />
      <SettingsMenu summaries={await getSettingsSummaries(ctx)} />
    </GlassPanel>
  );
}
