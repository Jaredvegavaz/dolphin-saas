import type { Metadata } from "next";
import { getTenantDb, hasMemberPermission, hasPosPermission } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import { PrintHubClient } from "@/components/printing/PrintHubClient";
import type { KitchenPrinterItem } from "@/components/printing/types";
import { PRINT_JOB_INCLUDE, toPrintJobItem } from "@/lib/print-jobs";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Impresoras",
};

export const dynamic = "force-dynamic";

export default async function PrintersPage() {
  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);

  const [printers, jobs] = await Promise.all([
    db.kitchenPrinter.findMany({
      where: { locationId: ctx.location.id },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      include: {
        kitchenStations: { where: { isActive: true }, select: { name: true } },
      },
    }),
    db.printJob.findMany({
      where: { locationId: ctx.location.id },
      include: PRINT_JOB_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const canManagePrinters = ctx.operator
    ? hasPosPermission(ctx.operator.posRole, "canManageCatalog") ||
      hasMemberPermission(ctx.memberRole, "canManageCatalog")
    : hasMemberPermission(ctx.memberRole, "canManageCatalog");

  const printerItems: KitchenPrinterItem[] = printers.map((p) => ({
    id: p.id,
    name: p.name,
    useType: p.useType,
    driverType: p.driverType,
    paperSize: p.paperSize,
    openCashDrawer: p.openCashDrawer,
    kitchenNames: p.kitchenStations.map((station) => station.name),
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
  }));

  return (
    <PrintHubClient
      timeZone={ctx.location.timezone}
      printers={printerItems}
      initialJobs={jobs.map(toPrintJobItem)}
      canManagePrinters={canManagePrinters}
      canOpenSettings={canManageCatalogContext(ctx)}
    />
  );
}
