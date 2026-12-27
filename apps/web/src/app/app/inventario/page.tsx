import type { Metadata } from "next";
import { loadInventoryWorkspaceData } from "@/components/inventory/inventory-loader";
import { InventorySectionTabs } from "@/components/inventory/InventorySectionTabs";
import { InventoryWorkspaceClient } from "@/components/inventory/InventoryWorkspaceClient";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Inventario" };
export const dynamic = "force-dynamic";

export default async function InventarioPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/inventario");
  const data = await loadInventoryWorkspaceData(ctx);
  return (
    <div className="flex flex-col gap-4">
      <InventorySectionTabs active="stock" />
      <InventoryWorkspaceClient data={data} />
    </div>
  );
}
