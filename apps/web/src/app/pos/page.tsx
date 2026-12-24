import type { Metadata } from "next";
import { getPosWorkspaceBootstrap } from "@/actions/pos-queries";
import { PosWorkspaceClient } from "@/components/pos/PosWorkspaceClient";
import { canUseMainMenu } from "@/components/shell/nav-items";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "POS · Caja" };
export const dynamic = "force-dynamic";

export default async function PosFullscreenPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string; tableId?: string }>;
}) {
  const resolvedParams = await searchParams;
  const ctx = await requireTenantContext();
  const bootstrap = await getPosWorkspaceBootstrap(ctx, {
    orderId: resolvedParams.orderId,
    tableId: resolvedParams.tableId,
  });

  return (
    <PosWorkspaceClient
      key={resolvedParams.orderId ?? resolvedParams.tableId ?? "new"}
      bootstrap={bootstrap}
      mode="fullscreen"
      canOpenMenu={canUseMainMenu(ctx.memberRole)}
      initialTableId={resolvedParams.tableId}
    />
  );
}
