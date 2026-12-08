import type { Metadata } from "next";
import { UserCheck } from "lucide-react";
import { ModulePlaceholder } from "@/components/shell/ModulePlaceholder";
import { esMxMessages } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Clientes" };
export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const ctx = await requireTenantContext();
  return (
    <ModulePlaceholder
      title={esMxMessages.emptyStates.customers.title}
      description={esMxMessages.emptyStates.customers.description}
      phaseBadge="Fase F4 · CRM y Tienda"
      branchName={ctx.location.name}
      icon={<UserCheck className="h-6 w-6" aria-hidden="true" />}
    />
  );
}
