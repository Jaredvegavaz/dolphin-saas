import type { Metadata } from "next";
import { getWaiterBootstrap } from "@/actions/waiter-queries";
import { WaiterWorkspaceClient } from "@/components/meseros/WaiterWorkspaceClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Dolphin Meseros",
};

export const dynamic = "force-dynamic";

export default async function MeserosPage({
  searchParams,
}: {
  searchParams: Promise<{ tableId?: string; orderId?: string }>;
}) {
  const resolvedParams = await searchParams;
  const ctx = await requireTenantContext();
  const bootstrap = await getWaiterBootstrap(ctx, {
    tableId: resolvedParams.tableId,
    orderId: resolvedParams.orderId,
  });

  return (
    <WaiterWorkspaceClient
      initialBootstrap={bootstrap}
      initialTableId={resolvedParams.tableId}
    />
  );
}
