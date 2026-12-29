import type { Prisma } from "@dolphin/db";
import { getOrderTitleWithFolio } from "@/components/pos/order-title";
import type { PrintJobItem } from "@/components/printing/types";

export const PRINT_JOB_INCLUDE = {
  printer: { select: { name: true, driverType: true, paperSize: true, openCashDrawer: true } },
  order: {
    select: {
      dailyFolio: true,
      ticketCode: true,
      customerName: true,
      serviceType: true,
      table: { select: { name: true } },
    },
  },
} satisfies Prisma.PrintJobInclude;

type PrintJobRow = Prisma.PrintJobGetPayload<{ include: typeof PRINT_JOB_INCLUDE }>;

/** A ticket for the printers screen and for the device that prints it. */
export function toPrintJobItem(job: PrintJobRow): PrintJobItem {
  return {
    id: job.id,
    printerId: job.printerId,
    printerName: job.printer?.name ?? "Sin impresora asignada",
    printerDriverType: job.printer?.driverType ?? "BROWSER",
    printerPaperSize: job.printer?.paperSize ?? "MM_80",
    openCashDrawer: job.printer?.openCashDrawer ?? false,
    orderId: job.orderId,
    orderTitle: job.order
      ? getOrderTitleWithFolio({ ...job.order, tableName: job.order.table?.name ?? null })
      : null,
    ticketCode: job.order?.ticketCode ?? null,
    jobType: job.jobType,
    status: job.status,
    payloadText: job.payloadText,
    escposBase64: job.escposBase64,
    claimedByDevice: job.claimedByDevice,
    claimedAt: job.claimedAt?.toISOString() ?? null,
    printedAt: job.printedAt?.toISOString() ?? null,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt.toISOString(),
  };
}
