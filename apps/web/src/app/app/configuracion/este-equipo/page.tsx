import type { Metadata } from "next";
import { getTenantDb } from "@dolphin/db";
import { DeviceSetupForm } from "@/components/settings/DeviceSetupForm";
import { readDeviceMemory } from "@/lib/device-cookie";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Este equipo" };
export const dynamic = "force-dynamic";

export default async function DeviceSettingsPage() {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/configuracion");
  const [device, printers] = await Promise.all([
    readDeviceMemory(),
    getTenantDb(ctx.tenantCtx).kitchenPrinter.findMany({
      where: { locationId: ctx.location.id, isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, driverType: true },
    }),
  ]);

  return (
    <DeviceSetupForm
      placeName={`${ctx.organization.name}, ${ctx.location.name}`}
      currentUse={device?.slug === ctx.organization.slug ? device.use : null}
      printers={printers}
    />
  );
}
