import type { Metadata } from "next";
import { getTenantDb, hasMemberPermission, hasPosPermission } from "@dolphin/db";
import { PrintHubClient } from "@/components/printing/PrintHubClient";
import type {
  KitchenPrinterItem,
  MenuCategoryOption,
  PrintJobItem,
} from "@/components/printing/types";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Impresoras",
};

export const dynamic = "force-dynamic";

export default async function PrintersPage() {
  const ctx = await requireTenantContext();
  const db = getTenantDb(ctx.tenantCtx);

  const [printers, categories, jobs] = await Promise.all([
    db.kitchenPrinter.findMany({
      where: { locationId: ctx.location.id },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    }),
    db.menuCategory.findMany({
      where: {
        isActive: true,
        OR: [{ locationId: null }, { locationId: ctx.location.id }],
      },
      orderBy: { sequence: "asc" },
      select: { id: true, name: true },
    }),
    db.printJob.findMany({
      where: { locationId: ctx.location.id },
      include: {
        printer: {
          select: {
            id: true,
            name: true,
            driverType: true,
            paperSize: true,
            openCashDrawer: true,
          },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            ticketCode: true,
          },
        },
      },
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
    routedCategoryIds: p.routedCategoryIds,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
  }));

  const categoryOptions: MenuCategoryOption[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
  }));

  const jobItems: PrintJobItem[] = jobs.map((job) => ({
    id: job.id,
    printerId: job.printerId,
    printerName: job.printer?.name ?? "Sin impresora asignada",
    printerDriverType: job.printer?.driverType ?? "BROWSER",
    printerPaperSize: job.printer?.paperSize ?? "MM_80",
    openCashDrawer: job.printer?.openCashDrawer ?? false,
    orderId: job.orderId,
    orderNumber: job.order?.orderNumber ?? null,
    ticketCode: job.order?.ticketCode ?? null,
    jobType: job.jobType,
    status: job.status,
    payloadText: job.payloadText,
    escposBase64: job.escposBase64,
    claimedByDevice: job.claimedByDevice,
    claimedAt: job.claimedAt ? job.claimedAt.toISOString() : null,
    printedAt: job.printedAt ? job.printedAt.toISOString() : null,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt.toISOString(),
  }));

  return (
    <PrintHubClient
      branchName={ctx.location.name}
      timeZone={ctx.location.timezone}
      printers={printerItems}
      categories={categoryOptions}
      initialJobs={jobItems}
      canManagePrinters={canManagePrinters}
    />
  );
}
