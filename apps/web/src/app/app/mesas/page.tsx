import type { Metadata } from "next";
import { UtensilsCrossed } from "lucide-react";
import { ModulePlaceholder } from "@/components/shell/ModulePlaceholder";
import { esMxMessages } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Mesas" };
export const dynamic = "force-dynamic";

export default async function MesasPage() {
  const ctx = await requireTenantContext();
  return (
    <ModulePlaceholder
      title={esMxMessages.emptyStates.tables.title}
      description={esMxMessages.emptyStates.tables.description}
      phaseBadge="Fase F1 · Salón"
      branchName={ctx.location.name}
      icon={<UtensilsCrossed className="h-6 w-6" aria-hidden="true" />}
    />
  );
}
