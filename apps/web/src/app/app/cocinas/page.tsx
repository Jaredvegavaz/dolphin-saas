import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantDb } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import { KitchensClient } from "@/components/kitchens/KitchensClient";
import { activeAlertDeviceWhere } from "@/lib/ready-alerts/send-ready-alert";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Cocinas",
};

export const dynamic = "force-dynamic";

export default async function KitchensPage() {
  const ctx = await requireTenantContext();
  if (!canManageCatalogContext(ctx)) redirect("/app");
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;

  const [stations, categories, printers, location, devices] = await Promise.all([
    db.kitchenStation.findMany({
      where: { locationId },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        workMode: true,
        usesScreen: true,
        isActive: true,
        printerId: true,
        printer: { select: { name: true } },
        routes: { select: { categoryId: true, menuItem: { select: { name: true } } } },
      },
    }),
    db.menuCategory.findMany({
      where: { isActive: true, OR: [{ locationId: null }, { locationId }] },
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.kitchenPrinter.findMany({
      where: { locationId, useType: "PREPARATION", isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
    db.location.findFirst({ where: { id: locationId }, select: { readyAlertAudience: true } }),
    db.readyAlertDevice.findMany({
      where: activeAlertDeviceWhere(locationId),
      select: { employee: { select: { fullName: true } }, user: { select: { name: true } } },
    }),
  ]);
  const phones = devices.map(({ employee, user }) => employee?.fullName ?? user?.name ?? "Sin nombre");

  return (
    <KitchensClient
      stations={stations.map(({ printer, routes, ...station }) => ({
        ...station,
        usesScreen: station.usesScreen || !printer,
        printerName: printer?.name ?? null,
        categoryIds: routes.flatMap((route) => route.categoryId ?? []),
        dishNames: routes.flatMap((route) => route.menuItem?.name ?? []),
      }))}
      categories={categories}
      printers={printers}
      readyAlerts={{
        audience: location?.readyAlertAudience ?? "TABLE_WAITER",
        phones: [...new Set(phones)].sort((a, b) => a.localeCompare(b, "es")),
      }}
    />
  );
}
