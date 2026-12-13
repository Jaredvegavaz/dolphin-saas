import type { Metadata } from "next";
import { loadHrWorkspaceBootstrap } from "@/actions/hr-queries";
import { HrWorkspaceClient } from "@/components/hr/HrWorkspaceClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Asistencia y turnos",
};

export const dynamic = "force-dynamic";

export default async function AsistenciaPage() {
  const ctx = await requireTenantContext();
  const initialData = await loadHrWorkspaceBootstrap(ctx);

  return <HrWorkspaceClient initialData={initialData} />;
}
