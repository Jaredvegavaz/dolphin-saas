import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTenantDb } from "@dolphin/db";
import { getPosWorkspaceBootstrap } from "@/actions/pos-queries";
import { PosWorkspaceClient } from "@/components/pos/PosWorkspaceClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Mesa · POS" };
export const dynamic = "force-dynamic";

export default async function TableWorkspacePage({
  params,
}: {
  params: Promise<{ tableId: string }>;
}) {
  const { tableId } = await params;
  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);

  const table = await db.restaurantTable.findFirst({
    where: { id: tableId, locationId: ctx.location.id, isActive: true },
    select: { id: true, parentTableId: true },
  });
  if (!table) {
    notFound();
  }

  const effectiveTableId = table.parentTableId ?? table.id;
  const bootstrap = await getPosWorkspaceBootstrap(ctx, { tableId: effectiveTableId });

  return (
    <PosWorkspaceClient
      bootstrap={bootstrap}
      mode="table"
      initialTableId={effectiveTableId}
    />
  );
}
