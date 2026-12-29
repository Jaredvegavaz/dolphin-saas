import type { Metadata } from "next";
import { loadInventoryWorkspaceData } from "@/components/inventory/inventory-loader";
import { INVENTORY_TABS } from "@/components/inventory/InventorySectionTabs";
import { InventoryWorkspaceClient } from "@/components/inventory/InventoryWorkspaceClient";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Inventario" };
export const dynamic = "force-dynamic";

export default async function InventarioPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string | string[] }>;
}) {
  const [{ ver }, ctx] = await Promise.all([searchParams, requireTenantContext()]);
  enforceAppRoleGuard(ctx.memberRole, "/app/inventario");
  return (
    <InventoryWorkspaceClient
      data={await loadInventoryWorkspaceData(ctx)}
      initialTab={INVENTORY_TABS.find((tab) => tab === ver) ?? "stock"}
    />
  );
}
