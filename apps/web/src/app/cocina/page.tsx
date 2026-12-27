import { cookies } from "next/headers";
import { canAccessKds, getKdsBoardBootstrap } from "@/actions/kds-queries";
import { KdsAccessGate } from "@/components/cocina/KdsAccessGate";
import { ASK_STATION, STATION_COOKIE, resolveStationId } from "@/components/cocina/kds-station-view";
import { KdsWorkspaceClient } from "@/components/cocina/KdsWorkspaceClient";
import { canUseBackOffice } from "@/components/shell/nav-items";
import { requireTenantContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function CocinaPage({
  searchParams,
}: {
  searchParams: Promise<{ cocina?: string | string[] }>;
}) {
  const ctx = await requireTenantContext();

  if (!canAccessKds(ctx)) {
    return (
      <KdsAccessGate locationId={ctx.location.id} locationName={ctx.location.name} />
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
      canOpenMenu={canUseBackOffice(ctx.memberRole)}
    />
  );
}
