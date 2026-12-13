import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { GlassPanel } from "@dolphin/ui";
import { loadFinanceWorkspaceData } from "@/actions/finance-queries";
import { canManageFinanceContext } from "@/actions/finance-shared";
import { FinanceWorkspaceClient } from "@/components/finance/FinanceWorkspaceClient";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Finanzas y CFDI 4.0",
};

export const dynamic = "force-dynamic";

export default async function FinanzasPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/finanzas");

  if (!canManageFinanceContext(ctx)) {
    return (
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-3 p-6 sm:p-8"
      >
        <div className="flex items-center gap-3 text-[var(--ink-primary)]">
          <ShieldAlert
            className="h-6 w-6 shrink-0 text-[var(--status-warning)]"
            aria-hidden="true"
          />
          <h1 className="text-xl font-semibold tracking-[-0.02em]">
            Acceso restringido a Finanzas y CFDI 4.0
          </h1>
        </div>
        <p className="text-sm text-[var(--ink-secondary)]">
          Solo propietarios y administradores con permiso{" "}
          <code className="font-mono text-xs">canManageFinance</code> pueden consultar
          estados financieros, pólizas SAT, gastos y facturación electrónica.
        </p>
      </GlassPanel>
    );
  }

  const data = await loadFinanceWorkspaceData(ctx, "month");
  return <FinanceWorkspaceClient data={data} />;
}
