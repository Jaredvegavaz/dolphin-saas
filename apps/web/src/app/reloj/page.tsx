import type { Metadata } from "next";
import { loadKioskBootstrap } from "@/actions/hr-queries";
import { ClockKioskClient } from "@/components/hr/ClockKioskClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Reloj checador",
  description: "Registro de entradas y salidas por PIN — dolphin",
};

export const dynamic = "force-dynamic";

export default async function RelojKioskPage({
  searchParams,
}: {
  searchParams: Promise<{ locationId?: string }>;
}) {
  const params = await searchParams;
  const ctx = await requireTenantContext();
  const initialData = await loadKioskBootstrap(ctx, params.locationId);

  return <ClockKioskClient initialData={initialData} />;
}
