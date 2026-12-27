import type { Metadata } from "next";
import { loadPurchasingWorkspaceData } from "@/actions/purchasing-queries";
import { InventorySectionTabs } from "@/components/inventory/InventorySectionTabs";
import { PurchasingWorkspaceClient } from "@/components/purchasing/PurchasingWorkspaceClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Compras",
};

export const dynamic = "force-dynamic";

export default async function ComprasPage() {
  const ctx = await requireTenantContext();
  const data = await loadPurchasingWorkspaceData(ctx);

  return (
    <div className="flex flex-col gap-4">
      <InventorySectionTabs active="purchasing" />
      <PurchasingWorkspaceClient data={data} />
    </div>
  );
}
