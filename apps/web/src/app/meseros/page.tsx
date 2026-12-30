import { getTenantDb } from "@dolphin/db";
import { getWaiterBootstrap } from "@/actions/waiter-queries";
import { WaiterWorkspaceClient } from "@/components/meseros/WaiterWorkspaceClient";
import { canUseBackOffice } from "@/components/shell/nav-items";
import { getPushKeys } from "@/lib/ready-alerts/push-keys";
import { requireTenantContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function MeserosPage({
  searchParams,
}: {
  searchParams: Promise<{ tableId?: string; orderId?: string; vista?: string }>;
}) {
  const resolvedParams = await searchParams;
  const ctx = await requireTenantContext();
  const [bootstrap, location] = await Promise.all([
    getWaiterBootstrap({
      tableId: resolvedParams.tableId,
      orderId: resolvedParams.orderId,
    }),
    getTenantDb(ctx.tenantCtx).location.findFirst({
      where: { id: ctx.location.id },
      select: { readyAlertAudience: true },
    }),
  ]);
  const usesAlerts = location !== null && location.readyAlertAudience !== "OFF";

  return (
    <WaiterWorkspaceClient
      initialBootstrap={bootstrap}
      canOpenMenu={canUseBackOffice(ctx.memberRole)}
      initialTableId={resolvedParams.tableId}
      initialTab={resolvedParams.vista === "recoger" ? "ready" : "tables"}
      alertPublicKey={usesAlerts ? (getPushKeys()?.publicKey ?? null) : null}
    />
  );
}
