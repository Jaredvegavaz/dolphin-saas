import type { Metadata } from "next";
import { ChefHat } from "lucide-react";
import { ModulePlaceholder } from "@/components/shell/ModulePlaceholder";
import { esMxMessages } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Pedidos" };
export const dynamic = "force-dynamic";

export default async function PedidosPage() {
  const ctx = await requireTenantContext();
  return (
    <ModulePlaceholder
      title={esMxMessages.emptyStates.orders.title}
      description={esMxMessages.emptyStates.orders.description}
      phaseBadge="Fase F1–F2 · POS y KDS"
      branchName={ctx.location.name}
      icon={<ChefHat className="h-6 w-6" aria-hidden="true" />}
    />
  );
}
