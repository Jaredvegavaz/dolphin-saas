import { cookies } from "next/headers";
import { canAccessKds, getKdsBoardBootstrap } from "@/actions/kds-queries";
import { KdsAccessGate } from "@/components/cocina/KdsAccessGate";
import { ASK_STATION, STATION_COOKIE, resolveStationId } from "@/components/cocina/kds-station-view";
import { KdsWorkspaceClient } from "@/components/cocina/KdsWorkspaceClient";
import { canUseMainMenu } from "@/components/shell/nav-items";
import { MEMBER_ROLE_LABELS, POS_ROLE_LABELS } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function CocinaPage({
  searchParams,
}: {
  searchParams: Promise<{ cocina?: string | string[] }>;
}) {
  const ctx = await requireTenantContext();

  if (!canAccessKds(ctx)) {
    const roleLabel = ctx.operator
      ? POS_ROLE_LABELS[ctx.operator.posRole]
      : MEMBER_ROLE_LABELS[ctx.memberRole];

    return (
      <KdsAccessGate
        locationId={ctx.location.id}
        locationName={ctx.location.name}
        currentRoleLabel={roleLabel}
      />
    );
  }

  const [bootstrap, params, cookieStore] = await Promise.all([
    getKdsBoardBootstrap(ctx),
    searchParams,
    cookies(),
  ]);
  const fromLink = typeof params.cocina === "string" ? params.cocina : null;
  const remembered = cookieStore.get(STATION_COOKIE)?.value;
  return (
    <KdsWorkspaceClient
      initialData={bootstrap}
      initialStationId={resolveStationId(fromLink ?? remembered, bootstrap.stations)}
      askStation={!fromLink && remembered === ASK_STATION}
      canOpenMenu={canUseMainMenu(ctx.memberRole)}
    />
  );
}
