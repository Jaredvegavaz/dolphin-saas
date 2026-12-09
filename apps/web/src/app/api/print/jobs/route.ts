import { NextResponse } from "next/server";
import { getTenantDb } from "@dolphin/db";
import { getPrintApiContext } from "../_auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const authResult = await getPrintApiContext();
  if (!authResult.ok) {
    return authResult.response;
  }

  const { ctx } = authResult;
  const db = getTenantDb(ctx.tenantCtx);

  const jobs = await db.printJob.findMany({
    where: { locationId: ctx.locationId },
    include: {
      printer: {
        select: {
          id: true,
          name: true,
          useType: true,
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
  });

  return NextResponse.json({
    locationId: ctx.locationId,
    jobs: jobs.map((job) => ({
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
    })),
  });
}
