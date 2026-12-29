import type { Metadata, Viewport } from "next";
import { getPosWorkspaceBootstrap } from "@/actions/pos-queries";
import { PosWorkspaceClient } from "@/components/pos/PosWorkspaceClient";
import { appIdentity, appViewport } from "@/lib/apps";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { ...appIdentity("caja"), title: "Vender" };
export const viewport: Viewport = appViewport("caja");
export const dynamic = "force-dynamic";

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string; tableId?: string }>;
}) {
  const { orderId, tableId } = await searchParams;
  const ctx = await requireTenantContext();
  const bootstrap = await getPosWorkspaceBootstrap(ctx, { orderId, tableId });
  const table = bootstrap.tables.find((candidate) => candidate.id === tableId);

  return (
    <PosWorkspaceClient
      key={orderId ?? tableId ?? "new"}
      bootstrap={bootstrap}
      access={{ memberRole: ctx.memberRole, hiddenFeatures: ctx.organization.hiddenFeatures }}
      initialTableId={table?.id}
      personName={ctx.user.name}
    />
  );
}
