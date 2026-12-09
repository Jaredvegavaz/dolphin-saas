import type { Metadata } from "next";
import { getFloorPlanBootstrap } from "@/actions/pos-floor-query";
import { FloorPlanClient } from "@/components/pos/FloorPlanClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Mesas" };
export const dynamic = "force-dynamic";

export default async function MesasPage() {
  const ctx = await requireTenantContext();
  const bootstrap = await getFloorPlanBootstrap(ctx);

  return <FloorPlanClient data={bootstrap} />;
}
