import { NextResponse } from "next/server";
import { getTenantDb } from "@dolphin/db";
import { unprintedJobsWhere } from "@/schemas/printing";
import { getPrintApiContext } from "../_auth";

export const dynamic = "force-dynamic";

/** Printers with tickets that should already be on paper. */
export async function GET() {
  const authResult = await getPrintApiContext();
  if (!authResult.ok) return authResult.response;

  const { ctx } = authResult;
  const db = getTenantDb(ctx.tenantCtx);
  const jobs = await db.printJob.findMany({
    where: unprintedJobsWhere(ctx.locationId),
    select: { printer: { select: { name: true } } },
    take: 100,
  });

  const countByPrinter = new Map<string, number>();
  for (const { printer } of jobs) {
    if (printer) countByPrinter.set(printer.name, (countByPrinter.get(printer.name) ?? 0) + 1);
  }
  return NextResponse.json({
    late: [...countByPrinter].map(([printerName, count]) => ({ printerName, count })),
  });
}
