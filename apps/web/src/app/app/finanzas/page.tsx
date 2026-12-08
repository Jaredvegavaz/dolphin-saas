import type { Metadata } from "next";
import { CreditCard } from "lucide-react";
import { ModulePlaceholder } from "@/components/shell/ModulePlaceholder";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Finanzas" };
export const dynamic = "force-dynamic";

export default async function FinanzasPage() {
  const ctx = await requireTenantContext();
  return (
    <ModulePlaceholder
      title="Finanzas y CFDI"
      description="Cortes de caja, pólizas contables, gastos y facturación electrónica estarán disponibles en esta sección."
      phaseBadge="Fase F5 · Contabilidad"
      branchName={ctx.location.name}
      icon={<CreditCard className="h-6 w-6" aria-hidden="true" />}
    />
  );
}
