import type { Metadata } from "next";
import { Receipt } from "lucide-react";
import { ModulePlaceholder } from "@/components/shell/ModulePlaceholder";
import { esMxMessages } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Menú" };
export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const ctx = await requireTenantContext();
  return (
    <ModulePlaceholder
      title={esMxMessages.emptyStates.menuItems.title}
      description={esMxMessages.emptyStates.menuItems.description}
      phaseBadge="Fase F1 · Catálogo"
      branchName={ctx.location.name}
      icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
    />
  );
}
