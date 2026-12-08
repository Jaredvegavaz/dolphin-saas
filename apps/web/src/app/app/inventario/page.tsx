import type { Metadata } from "next";
import { Package } from "lucide-react";
import { ModulePlaceholder } from "@/components/shell/ModulePlaceholder";
import { esMxMessages } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Inventario" };
export const dynamic = "force-dynamic";

export default async function InventarioPage() {
  const ctx = await requireTenantContext();
  return (
    <ModulePlaceholder
      title={esMxMessages.emptyStates.inventory.title}
      description={esMxMessages.emptyStates.inventory.description}
      phaseBadge="Fase F3 · Inventario"
      branchName={ctx.location.name}
      icon={<Package className="h-6 w-6" aria-hidden="true" />}
    />
  );
}
